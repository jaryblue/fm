// Native macOS CoreGraphics + AppKit + ImageIO + AVFoundation compositor
// Encodes frames in-process to JPEG via ImageIO and writes passthrough QuickTime .mov (MJPEG + PCM WAV)
// 100% sandbox-safe (zero VideoToolbox IPC), with sample-accurate BGM beat-stop ducking & fade-out.

#import <Foundation/Foundation.h>
#import <AVFoundation/AVFoundation.h>
#import <CoreGraphics/CoreGraphics.h>
#import <CoreMedia/CoreMedia.h>
#import <ImageIO/ImageIO.h>
#import <AppKit/AppKit.h>

static CGImageRef LoadImage(NSString *path) {
    NSURL *url = [NSURL fileURLWithPath:path];
    CGImageSourceRef src = CGImageSourceCreateWithURL((__bridge CFURLRef)url, NULL);
    if (!src) return NULL;
    CGImageRef img = CGImageSourceCreateImageAtIndex(src, 0, NULL);
    CFRelease(src);
    return img;
}

static NSData *EncodeJPEG(CGImageRef img, CGFloat quality) {
    NSMutableData *out = [NSMutableData data];
    CGImageDestinationRef dst = CGImageDestinationCreateWithData((__bridge CFMutableDataRef)out, CFSTR("public.jpeg"), 1, NULL);
    if (!dst) return nil;
    NSDictionary *opts = @{ (__bridge NSString *)kCGImageDestinationLossyCompressionQuality: @(quality) };
    CGImageDestinationAddImage(dst, img, (__bridge CFDictionaryRef)opts);
    BOOL ok = CGImageDestinationFinalize(dst);
    CFRelease(dst);
    return ok ? out : nil;
}

static NSColor *HexColor(NSString *hex, CGFloat alpha) {
    unsigned int rgb = 0;
    NSScanner *scanner = [NSScanner scannerWithString:[hex stringByReplacingOccurrencesOfString:@"#" withString:@""]];
    [scanner scanHexInt:&rgb];
    return [NSColor colorWithSRGBRed:((rgb >> 16) & 0xFF) / 255.0
                               green:((rgb >> 8) & 0xFF) / 255.0
                                blue:(rgb & 0xFF) / 255.0
                               alpha:alpha];
}

static CGFloat Clamp01(CGFloat v) {
    return v < 0.0 ? 0.0 : (v > 1.0 ? 1.0 : v);
}

static CGFloat EaseOutCubic(CGFloat t) {
    t = Clamp01(t);
    CGFloat inv = 1.0 - t;
    return 1.0 - inv * inv * inv;
}

static CGFloat EaseOutBack(CGFloat t) {
    t = Clamp01(t);
    CGFloat c1 = 1.70158;
    CGFloat c3 = c1 + 1.0;
    CGFloat x = t - 1.0;
    return 1.0 + c3 * x * x * x + c1 * x * x;
}

static void DrawCenteredText(NSString *text,
                             CGFloat centerX,
                             CGFloat centerY,
                             CGFloat maxWidth,
                             CGFloat fontSize,
                             NSColor *fillColor,
                             NSColor *strokeColor,
                             CGFloat strokeWidth,
                             CGFloat scale) {
    if (!text || text.length == 0) return;

    NSFont *font = [NSFont fontWithName:@"PingFangSC-Semibold" size:fontSize];
    if (!font) font = [NSFont boldSystemFontOfSize:fontSize];

    NSMutableParagraphStyle *para = [[NSMutableParagraphStyle alloc] init];
    para.alignment = NSTextAlignmentCenter;
    para.lineBreakMode = NSLineBreakByWordWrapping;

    NSShadow *shadow = [[NSShadow alloc] init];
    shadow.shadowColor = [NSColor colorWithSRGBRed:0 green:0 blue:0 alpha:0.85];
    shadow.shadowOffset = NSMakeSize(0, -4);
    shadow.shadowBlurRadius = 6.0;

    NSDictionary *strokeAttrs = @{
        NSFontAttributeName: font,
        NSParagraphStyleAttributeName: para,
        NSStrokeColorAttributeName: strokeColor,
        NSStrokeWidthAttributeName: @(strokeWidth),
        NSShadowAttributeName: shadow,
    };
    NSDictionary *fillAttrs = @{
        NSFontAttributeName: font,
        NSParagraphStyleAttributeName: para,
        NSForegroundColorAttributeName: fillColor,
    };

    NSRect bounds = [text boundingRectWithSize:NSMakeSize(maxWidth, 400)
                                       options:NSStringDrawingUsesLineFragmentOrigin | NSStringDrawingUsesFontLeading
                                    attributes:fillAttrs];
    CGFloat w = ceil(bounds.size.width) + 20.0;
    CGFloat h = ceil(bounds.size.height) + 12.0;

    NSGraphicsContext *gctx = [NSGraphicsContext currentContext];
    [gctx saveGraphicsState];

    NSAffineTransform *xf = [NSAffineTransform transform];
    [xf translateXBy:centerX yBy:centerY];
    [xf scaleBy:scale];
    [xf concat];

    NSRect drawRect = NSMakeRect(-w * 0.5, -h * 0.5, w, h);
    if (strokeWidth > 0) {
        [text drawWithRect:drawRect options:NSStringDrawingUsesLineFragmentOrigin | NSStringDrawingUsesFontLeading attributes:strokeAttrs];
    }
    [text drawWithRect:drawRect options:NSStringDrawingUsesLineFragmentOrigin | NSStringDrawingUsesFontLeading attributes:fillAttrs];

    [gctx restoreGraphicsState];
}

static void DrawPitchPrintBackdrop(CGContextRef ctx, CGFloat W, CGFloat H, CGFloat t) {
    CGContextSetRGBFillColor(ctx, 13.0/255.0, 32.0/255.0, 25.0/255.0, 1.0);
    CGContextFillRect(ctx, CGRectMake(0, 0, W, H));

    CGContextSaveGState(ctx);
    CGContextSetRGBFillColor(ctx, 22.0/255.0, 48.0/255.0, 38.0/255.0, 0.35);
    CGFloat stripeW = 28.0;
    CGFloat shift = fmod(t * 24.0, stripeW * 2.0);
    for (CGFloat x = -H; x < W + H; x += stripeW * 2.0) {
        CGContextBeginPath(ctx);
        CGContextMoveToPoint(ctx, x + shift, 0);
        CGContextAddLineToPoint(ctx, x + stripeW + shift, 0);
        CGContextAddLineToPoint(ctx, x + stripeW + H * 0.45 + shift, H);
        CGContextAddLineToPoint(ctx, x + H * 0.45 + shift, H);
        CGContextClosePath(ctx);
        CGContextFillPath(ctx);
    }
    CGContextRestoreGState(ctx);

    CGFloat m = 24.0;
    CGContextSetRGBStrokeColor(ctx, 244.0/255.0, 239.0/255.0, 228.0/255.0, 0.32);
    CGContextSetLineWidth(ctx, 2.0);
    CGContextStrokeRect(ctx, CGRectMake(m, m, W - m * 2, H - m * 2));
    CGContextSetRGBStrokeColor(ctx, 216.0/255.0, 168.0/255.0, 66.0/255.0, 0.28);
    CGContextSetLineWidth(ctx, 1.0);
    CGContextStrokeRect(ctx, CGRectMake(m + 6, m + 6, W - (m + 6) * 2, H - (m + 6) * 2));
}

static void DrawBadgePill(CGContextRef ctx, NSString *text, CGFloat x, CGFloat y, CGFloat fontSize) {
    if (!text || text.length == 0) return;
    NSFont *font = [NSFont fontWithName:@"PingFangSC-Semibold" size:fontSize];
    if (!font) font = [NSFont boldSystemFontOfSize:fontSize];
    NSDictionary *attrs = @{
        NSFontAttributeName: font,
        NSForegroundColorAttributeName: HexColor(@"#F4EFE4", 1.0),
    };
    NSSize sz = [text sizeWithAttributes:attrs];
    CGFloat padX = 16.0, padY = 8.0;
    CGFloat w = sz.width + padX * 2;
    CGFloat h = sz.height + padY * 2;
    CGRect rect = CGRectMake(x, y, w, h);

    CGContextSetRGBFillColor(ctx, 0, 0, 0, 0.65);
    CGContextFillRect(ctx, CGRectOffset(rect, 4, -4));

    CGContextSetRGBFillColor(ctx, 13.0/255.0, 32.0/255.0, 25.0/255.0, 0.92);
    CGContextFillRect(ctx, rect);

    CGContextSetRGBFillColor(ctx, 224.0/255.0, 58.0/255.0, 46.0/255.0, 1.0);
    CGContextFillRect(ctx, CGRectMake(x, y, 6.0, h));

    CGContextSetRGBStrokeColor(ctx, 244.0/255.0, 239.0/255.0, 228.0/255.0, 0.85);
    CGContextSetLineWidth(ctx, 2.0);
    CGContextStrokeRect(ctx, rect);

    [text drawAtPoint:NSMakePoint(x + padX + 2, y + padY - 1) withAttributes:attrs];
}

static void DrawSubtitleBar(CGContextRef ctx, NSString *topLine, NSString *mainLine, CGFloat W, CGFloat baseY, CGFloat maxWidth, CGFloat topSize, CGFloat mainSize, CGFloat localT) {
    CGFloat pop = 0.88 + 0.12 * EaseOutBack(localT / 0.22);
    CGColorSpaceRef cs = CGColorSpaceCreateDeviceRGB();
    CGFloat locs[2] = {0.0, 1.0};
    CGFloat comps[8] = {
        0.04, 0.09, 0.07, 0.86,
        0.04, 0.09, 0.07, 0.0
    };
    CGGradientRef grad = CGGradientCreateWithColorComponents(cs, comps, locs, 2);
    CGContextDrawLinearGradient(ctx, grad, CGPointMake(0, 0), CGPointMake(0, baseY + 150), 0);
    CGGradientRelease(grad);
    CGColorSpaceRelease(cs);

    if (topLine.length > 0) {
        DrawCenteredText(topLine, W * 0.5, baseY + 28 + mainSize * 0.95 + topSize * 0.65, maxWidth, topSize,
                         HexColor(@"#F4EFE4", 0.96), HexColor(@"#091410", 1.0), 6.0, 1.0);
    }
    if (mainLine.length > 0) {
        DrawCenteredText(mainLine, W * 0.5, baseY + 24, maxWidth, mainSize,
                         HexColor(@"#C8F230", 1.0), HexColor(@"#091410", 1.0), 8.0, pop);
    }
}

static void DrawZoomedImage(CGContextRef ctx, CGImageRef img, CGRect targetRect, CGFloat zoom, CGFloat focusX, CGFloat focusY) {
    if (!img) return;
    CGFloat iw = CGImageGetWidth(img);
    CGFloat ih = CGImageGetHeight(img);
    CGFloat aspectT = targetRect.size.width / targetRect.size.height;
    CGFloat aspectI = iw / ih;

    CGFloat drawW, drawH;
    if (aspectI > aspectT) {
        drawH = targetRect.size.height * zoom;
        drawW = drawH * aspectI;
    } else {
        drawW = targetRect.size.width * zoom;
        drawH = drawW / aspectI;
    }

    CGFloat dx = targetRect.origin.x + targetRect.size.width * 0.5 - drawW * focusX;
    CGFloat dy = targetRect.origin.y + targetRect.size.height * 0.5 - drawH * focusY;

    if (dx > targetRect.origin.x) dx = targetRect.origin.x;
    if (dx + drawW < targetRect.origin.x + targetRect.size.width) dx = targetRect.origin.x + targetRect.size.width - drawW;
    if (dy > targetRect.origin.y) dy = targetRect.origin.y;
    if (dy + drawH < targetRect.origin.y + targetRect.size.height) dy = targetRect.origin.y + targetRect.size.height - drawH;

    CGContextSaveGState(ctx);
    CGContextClipToRect(ctx, targetRect);
    CGContextSetInterpolationQuality(ctx, kCGInterpolationHigh);
    CGContextDrawImage(ctx, CGRectMake(dx, dy, drawW, drawH), img);
    CGContextRestoreGState(ctx);
}

static BOOL SavePNG(CGImageRef img, NSString *path) {
    NSURL *url = [NSURL fileURLWithPath:path];
    CGImageDestinationRef dst = CGImageDestinationCreateWithURL((__bridge CFURLRef)url, CFSTR("public.png"), 1, NULL);
    if (!dst) return NO;
    CGImageDestinationAddImage(dst, img, NULL);
    BOOL ok = CGImageDestinationFinalize(dst);
    CFRelease(dst);
    return ok;
}

int main(int argc, const char * argv[]) {
    @autoreleasepool {
        if (argc < 2) {
            fprintf(stderr, "Usage: promo_render_v1 <config.json>\n");
            return 1;
        }
        NSString *cfgPath = [NSString stringWithUTF8String:argv[1]];
        NSData *data = [NSData dataWithContentsOfFile:cfgPath];
        if (!data) {
            fprintf(stderr, "Cannot read config: %s\n", argv[1]);
            return 1;
        }
        NSError *err = nil;
        NSDictionary *cfg = [NSJSONSerialization JSONObjectWithData:data options:0 error:&err];
        if (!cfg) {
            fprintf(stderr, "Invalid JSON: %s\n", err.localizedDescription.UTF8String);
            return 1;
        }

        NSInteger W = [cfg[@"width"] integerValue];
        NSInteger H = [cfg[@"height"] integerValue];
        NSInteger fps = [cfg[@"fps"] integerValue];
        BOOL isVertical = (H > W);
        double totalSec = [cfg[@"totalSec"] doubleValue];
        NSInteger totalFrames = (NSInteger)llround(totalSec * fps);
        NSString *videoOnlyPath = cfg[@"videoOnlyPath"];
        NSString *finalMp4Path = cfg[@"finalMp4Path"];
        NSString *bgmPath = cfg[@"bgmPath"];
        double bgmOffsetSec = [cfg[@"bgmOffsetSec"] doubleValue];
        NSString *logoPath = cfg[@"logoPath"];
        NSString *previewDir = cfg[@"previewDir"];
        NSArray<NSNumber *> *previewTimes = cfg[@"previewTimes"];
        NSArray<NSDictionary *> *segments = cfg[@"segments"];
        NSString *verticalHookTop = cfg[@"verticalHookTop"] ?: @"";
        NSString *verticalHookSub = cfg[@"verticalHookSub"] ?: @"";

        CGImageRef logoImg = logoPath.length > 0 ? LoadImage(logoPath) : NULL;

        NSMutableDictionary<NSString *, NSArray<NSString *> *> *frameCache = [NSMutableDictionary dictionary];
        NSFileManager *fm = [NSFileManager defaultManager];
        for (NSDictionary *seg in segments) {
            NSString *dir = seg[@"framesDir"];
            if (dir.length > 0 && !frameCache[dir]) {
                NSArray<NSString *> *files = [[fm contentsOfDirectoryAtPath:dir error:nil]
                    filteredArrayUsingPredicate:[NSPredicate predicateWithFormat:@"SELF ENDSWITH '.png'"]];
                files = [files sortedArrayUsingSelector:@selector(compare:)];
                NSMutableArray<NSString *> *full = [NSMutableArray arrayWithCapacity:files.count];
                for (NSString *f in files) [full addObject:[dir stringByAppendingPathComponent:f]];
                frameCache[dir] = full;
            }
        }

        [fm removeItemAtPath:videoOnlyPath error:nil];
        [fm removeItemAtPath:finalMp4Path error:nil];

        // Pass 1: Passthrough JPEG CMSampleBuffer -> QuickTime .mov (ZERO VideoToolbox!)
        CMVideoFormatDescriptionRef videoDesc = NULL;
        OSStatus fdStatus = CMVideoFormatDescriptionCreate(kCFAllocatorDefault,
                                                           kCMVideoCodecType_JPEG,
                                                           (int32_t)W, (int32_t)H,
                                                           NULL, &videoDesc);
        if (fdStatus != noErr || !videoDesc) {
            fprintf(stderr, "CMVideoFormatDescriptionCreate failed: %d\n", (int)fdStatus);
            return 1;
        }

        NSURL *videoOnlyURL = [NSURL fileURLWithPath:videoOnlyPath];
        AVAssetWriter *writer = [[AVAssetWriter alloc] initWithURL:videoOnlyURL fileType:AVFileTypeQuickTimeMovie error:&err];
        if (!writer) {
            fprintf(stderr, "AVAssetWriter error: %s\n", err.localizedDescription.UTF8String);
            return 1;
        }

        AVAssetWriterInput *input = [AVAssetWriterInput assetWriterInputWithMediaType:AVMediaTypeVideo
                                                                       outputSettings:nil
                                                                     sourceFormatHint:videoDesc];
        input.expectsMediaDataInRealTime = NO;
        [writer addInput:input];

        if (![writer startWriting]) {
            fprintf(stderr, "startWriting failed: %s\n", writer.error.description.UTF8String);
            return 1;
        }
        [writer startSessionAtSourceTime:kCMTimeZero];

        CGColorSpaceRef colorSpace = CGColorSpaceCreateDeviceRGB();
        NSMutableSet<NSNumber *> *savedPreviews = [NSMutableSet set];

        CGContextRef ctx = CGBitmapContextCreate(NULL, W, H, 8, W * 4, colorSpace,
                                                 kCGBitmapByteOrder32Little | kCGImageAlphaPremultipliedFirst);

        for (NSInteger f = 0; f < totalFrames; f++) {
            @autoreleasepool {
                double t = (double)f / (double)fps;

                NSDictionary *seg = nil;
                for (NSDictionary *s in segments) {
                    double st = [s[@"start"] doubleValue];
                    double en = [s[@"end"] doubleValue];
                    if (t >= st && t < en) { seg = s; break; }
                }
                if (!seg) seg = segments.lastObject;

                double segStart = [seg[@"start"] doubleValue];
                double segEnd = [seg[@"end"] doubleValue];
                double segDur = MAX(0.01, segEnd - segStart);
                double localT = t - segStart;
                double progress = Clamp01(localT / segDur);
                NSString *kind = seg[@"kind"];

                NSGraphicsContext *nsCtx = [NSGraphicsContext graphicsContextWithCGContext:ctx flipped:NO];
                [NSGraphicsContext saveGraphicsState];
                [NSGraphicsContext setCurrentContext:nsCtx];

                if ([kind isEqualToString:@"clip"]) {
                    NSArray<NSString *> *files = frameCache[seg[@"framesDir"]];
                    CGImageRef frameImg = NULL;
                    if (files.count > 0) {
                        NSInteger idx = (NSInteger)floor(localT * fps);
                        if (idx >= (NSInteger)files.count) idx = files.count - 1;
                        if (idx < 0) idx = 0;
                        frameImg = LoadImage(files[idx]);
                    }

                    CGFloat z0 = [seg[@"zoomStart"] doubleValue];
                    CGFloat z1 = [seg[@"zoomEnd"] doubleValue];
                    CGFloat zoom = z0 + (z1 - z0) * EaseOutCubic(progress);
                    CGFloat fx = seg[@"focusX"] ? [seg[@"focusX"] doubleValue] : 0.5;
                    CGFloat fy = seg[@"focusY"] ? [seg[@"focusY"] doubleValue] : 0.5;

                    if (isVertical) {
                        DrawPitchPrintBackdrop(ctx, W, H, t);
                        DrawCenteredText(verticalHookTop, W * 0.5, H - 115, W - 70, 42,
                                         HexColor(@"#F4EFE4", 1.0), HexColor(@"#091410", 1.0), 6.0, 1.0);
                        DrawCenteredText(verticalHookSub, W * 0.5, H - 175, W - 70, 28,
                                         HexColor(@"#D8A842", 1.0), HexColor(@"#091410", 1.0), 5.0, 1.0);

                        CGRect vp = CGRectMake(28, 330, W - 56, 670);
                        CGContextSetRGBFillColor(ctx, 0, 0, 0, 0.7);
                        CGContextFillRect(ctx, CGRectOffset(vp, 8, -8));
                        DrawZoomedImage(ctx, frameImg, vp, zoom * 1.12, fx, fy);
                        CGContextSetRGBStrokeColor(ctx, 244.0/255.0, 239.0/255.0, 228.0/255.0, 0.92);
                        CGContextSetLineWidth(ctx, 4.0);
                        CGContextStrokeRect(ctx, vp);

                        DrawBadgePill(ctx, seg[@"badge"], 44, vp.origin.y + vp.size.height - 54, 22);
                        DrawSubtitleBar(ctx, seg[@"subTop"], seg[@"subMain"], W, 145, W - 80, 32, 46, localT);
                    } else {
                        DrawZoomedImage(ctx, frameImg, CGRectMake(0, 0, W, H), zoom, fx, fy);
                        DrawBadgePill(ctx, seg[@"badge"], 36, H - 78, 22);
                        DrawSubtitleBar(ctx, seg[@"subTop"], seg[@"subMain"], W, 56, 980, 30, 46, localT);
                    }

                    if ([seg[@"flashIn"] boolValue] && localT < 0.14) {
                        CGFloat alpha = (1.0 - localT / 0.14) * 0.65;
                        CGContextSetRGBFillColor(ctx, 1, 1, 1, alpha);
                        CGContextFillRect(ctx, CGRectMake(0, 0, W, H));
                    }

                    if (frameImg) CGImageRelease(frameImg);
                } else if ([kind isEqualToString:@"card"]) {
                    DrawPitchPrintBackdrop(ctx, W, H, t);
                    CGFloat s1 = 0.75 + 0.25 * EaseOutBack(localT / 0.28);
                    CGFloat s2 = localT > 0.35 ? (0.72 + 0.28 * EaseOutBack((localT - 0.35) / 0.30)) : 0.001;

                    CGFloat cy = H * 0.5;
                    DrawCenteredText(seg[@"title"], W * 0.5, cy + (isVertical ? 85 : 58), W - 120,
                                     isVertical ? 64 : 68, HexColor(@"#F4EFE4", 1.0), HexColor(@"#07100C", 1.0), 8.0, s1);
                    if (localT > 0.35) {
                        DrawCenteredText(seg[@"subtitle"], W * 0.5, cy - (isVertical ? 30 : 38), W - 110,
                                         isVertical ? 48 : 54, HexColor(@"#C8F230", 1.0), HexColor(@"#07100C", 1.0), 8.0, s2);
                    }
                    CGFloat barW = (isVertical ? 360 : 520) * EaseOutCubic(localT / 0.35);
                    CGContextSetRGBFillColor(ctx, 224.0/255.0, 58.0/255.0, 46.0/255.0, 1.0);
                    CGContextFillRect(ctx, CGRectMake((W - barW) * 0.5, cy + (isVertical ? 14 : 6), barW, 6.0));
                } else if ([kind isEqualToString:@"endcard"]) {
                    DrawPitchPrintBackdrop(ctx, W, H, t);

                    CGFloat slam = EaseOutBack(localT / 0.35);
                    CGFloat scale = 1.32 - 0.32 * slam;
                    CGFloat shakeX = 0, shakeY = 0;
                    if (localT >= 0.28 && localT < 0.52) {
                        CGFloat decay = 1.0 - (localT - 0.28) / 0.24;
                        shakeX = sin(localT * 90.0) * 6.0 * decay;
                        shakeY = cos(localT * 110.0) * 4.0 * decay;
                    }

                    if (logoImg) {
                        CGFloat lw = CGImageGetWidth(logoImg);
                        CGFloat lh = CGImageGetHeight(logoImg);
                        CGFloat targetW = (isVertical ? W * 0.80 : W * 0.56) * scale;
                        CGFloat targetH = targetW * (lh / lw);
                        CGRect lRect = CGRectMake((W - targetW) * 0.5 + shakeX,
                                                  H * 0.55 - targetH * 0.5 + shakeY,
                                                  targetW, targetH);
                        CGContextSetInterpolationQuality(ctx, kCGInterpolationHigh);
                        CGContextDrawImage(ctx, lRect, logoImg);
                    }

                    if (localT > 0.32) {
                        CGFloat ctaScale = 0.85 + 0.15 * EaseOutBack((localT - 0.32) / 0.28);
                        DrawCenteredText(seg[@"ctaMain"], W * 0.5, H * 0.28, W - 120,
                                         isVertical ? 44 : 44, HexColor(@"#C8F230", 1.0), HexColor(@"#07100C", 1.0), 7.0, ctaScale);
                        DrawCenteredText(seg[@"ctaSub"], W * 0.5, H * 0.19, W - 120,
                                         isVertical ? 26 : 26, HexColor(@"#F4EFE4", 0.90), HexColor(@"#07100C", 1.0), 5.0, 1.0);
                    }

                    if (t > totalSec - 0.45) {
                        CGFloat fa = Clamp01((t - (totalSec - 0.45)) / 0.45);
                        CGContextSetRGBFillColor(ctx, 8.0/255.0, 18.0/255.0, 14.0/255.0, fa);
                        CGContextFillRect(ctx, CGRectMake(0, 0, W, H));
                    }
                }

                // Thin top progress bar
                CGContextSetRGBFillColor(ctx, 200.0/255.0, 242.0/255.0, 48.0/255.0, 0.9);
                CGContextFillRect(ctx, CGRectMake(0, H - 5, W * (t / totalSec), 5));

                CGImageRef frameSnapshot = CGBitmapContextCreateImage(ctx);
                [NSGraphicsContext restoreGraphicsState];

                // Save preview keyframes
                if (previewDir.length > 0 && previewTimes.count > 0 && frameSnapshot) {
                    for (NSNumber *pt in previewTimes) {
                        if (![savedPreviews containsObject:pt] && fabs(t - pt.doubleValue) < (0.55 / fps)) {
                            NSString *pFile = [previewDir stringByAppendingPathComponent:
                                               [NSString stringWithFormat:@"preview_%04.1fs.png", pt.doubleValue]];
                            SavePNG(frameSnapshot, pFile);
                            [savedPreviews addObject:pt];
                        }
                    }
                }

                // Compress frame in-process to JPEG and wrap as CMSampleBuffer
                NSData *jpeg = EncodeJPEG(frameSnapshot, 0.85);
                CGImageRelease(frameSnapshot);
                if (!jpeg) {
                    fprintf(stderr, "JPEG encode failed at frame %ld\n", (long)f);
                    return 1;
                }

                CMBlockBufferRef blockBuf = NULL;
                CMBlockBufferCreateWithMemoryBlock(kCFAllocatorDefault, NULL, jpeg.length,
                                                   kCFAllocatorDefault, NULL, 0, jpeg.length, 0, &blockBuf);
                CMBlockBufferReplaceDataBytes(jpeg.bytes, blockBuf, 0, jpeg.length);

                CMSampleTimingInfo timing;
                timing.duration = CMTimeMake(1, (int32_t)fps);
                timing.presentationTimeStamp = CMTimeMake(f, (int32_t)fps);
                timing.decodeTimeStamp = kCMTimeInvalid;

                size_t sampleSize = jpeg.length;
                CMSampleBufferRef sampleBuf = NULL;
                CMSampleBufferCreateReady(kCFAllocatorDefault, blockBuf, videoDesc, 1, 1, &timing, 1, &sampleSize, &sampleBuf);
                CFRelease(blockBuf);

                while (!input.readyForMoreMediaData) {
                    [NSThread sleepForTimeInterval:0.002];
                }
                if (![input appendSampleBuffer:sampleBuf]) {
                    fprintf(stderr, "appendSampleBuffer failed at frame %ld: %s\n",
                            (long)f, writer.error.description.UTF8String);
                    CFRelease(sampleBuf);
                    return 1;
                }
                CFRelease(sampleBuf);
            }
        }

        CGContextRelease(ctx);
        CGColorSpaceRelease(colorSpace);
        if (logoImg) CGImageRelease(logoImg);
        CFRelease(videoDesc);
        [input markAsFinished];

        dispatch_semaphore_t writeSem = dispatch_semaphore_create(0);
        [writer finishWritingWithCompletionHandler:^{
            dispatch_semaphore_signal(writeSem);
        }];
        dispatch_semaphore_wait(writeSem, DISPATCH_TIME_FOREVER);

        if (writer.status != AVAssetWriterStatusCompleted) {
            fprintf(stderr, "Writer failed: %s\n", writer.error.description.UTF8String);
            return 1;
        }

        // Pass 2: Build volume-enveloped WAV from BGM (beat-stop ducking 8.0-10.0s + 1.5s fade-out)
        NSString *wavPath = [videoOnlyPath stringByAppendingString:@".wav"];
        [fm removeItemAtPath:wavPath error:nil];
        BOOL hasAudio = NO;
        if (bgmPath.length > 0 && [fm fileExistsAtPath:bgmPath]) {
            AVURLAsset *aAsset = [AVURLAsset URLAssetWithURL:[NSURL fileURLWithPath:bgmPath] options:nil];
            AVAssetTrack *aTrack = [aAsset tracksWithMediaType:AVMediaTypeAudio].firstObject;
            if (aTrack) {
                AVAssetReader *audioReader = [[AVAssetReader alloc] initWithAsset:aAsset error:&err];
                audioReader.timeRange = CMTimeRangeMake(CMTimeMakeWithSeconds(bgmOffsetSec, 48000),
                                                        CMTimeMakeWithSeconds(totalSec, 48000));
                NSDictionary *readSettings = @{
                    AVFormatIDKey: @(kAudioFormatLinearPCM),
                    AVSampleRateKey: @(48000),
                    AVNumberOfChannelsKey: @(2),
                    AVLinearPCMBitDepthKey: @(16),
                    AVLinearPCMIsFloatKey: @NO,
                    AVLinearPCMIsBigEndianKey: @NO,
                    AVLinearPCMIsNonInterleaved: @NO,
                };
                AVAssetReaderTrackOutput *aOut = [AVAssetReaderTrackOutput assetReaderTrackOutputWithTrack:aTrack outputSettings:readSettings];
                if ([audioReader canAddOutput:aOut]) {
                    [audioReader addOutput:aOut];
                    NSMutableData *pcm = [NSMutableData data];
                    if ([audioReader startReading]) {
                        int64_t sampleCursor = 0;
                        while (audioReader.status == AVAssetReaderStatusReading) {
                            CMSampleBufferRef sb = [aOut copyNextSampleBuffer];
                            if (!sb) break;
                            CMBlockBufferRef bb = CMSampleBufferGetDataBuffer(sb);
                            if (bb) {
                                size_t len = 0;
                                char *ptr = NULL;
                                if (CMBlockBufferGetDataPointer(bb, 0, NULL, &len, &ptr) == kCMBlockBufferNoErr && ptr) {
                                    NSMutableData *chunk = [NSMutableData dataWithBytes:ptr length:len];
                                    int16_t *samples = (int16_t *)chunk.mutableBytes;
                                    size_t numFrames = len / (2 * sizeof(int16_t));
                                    for (size_t i = 0; i < numFrames; i++) {
                                        double at = (double)(sampleCursor + (int64_t)i) / 48000.0;
                                        double gain = 0.85;
                                        if (at >= 7.85 && at < 8.03) {
                                            gain = 0.85 - 0.81 * ((at - 7.85) / 0.18);
                                        } else if (at >= 8.03 && at < 9.90) {
                                            gain = 0.04;
                                        } else if (at >= 9.90 && at < 10.05) {
                                            gain = 0.04 + 0.96 * ((at - 9.90) / 0.15);
                                        } else if (at >= 10.05 && at < totalSec - 1.5) {
                                            gain = 1.0;
                                        } else if (at >= totalSec - 1.5) {
                                            gain = MAX(0.0, 1.0 - (at - (totalSec - 1.5)) / 1.5);
                                        }
                                        samples[i * 2] = (int16_t)llround(samples[i * 2] * gain);
                                        samples[i * 2 + 1] = (int16_t)llround(samples[i * 2 + 1] * gain);
                                    }
                                    [pcm appendData:chunk];
                                    sampleCursor += (int64_t)numFrames;
                                }
                            }
                            CFRelease(sb);
                        }
                    }
                    if (pcm.length > 0) {
                        uint32_t dataSize = (uint32_t)pcm.length;
                        uint32_t riffSize = 36 + dataSize;
                        uint32_t fmtSize = 16;
                        uint16_t audioFmt = 1, numCh = 2, blockAlign = 4, bitsPerSample = 16;
                        uint32_t sampleRate = 48000, byteRate = 48000 * 4;
                        NSMutableData *wav = [NSMutableData dataWithCapacity:44 + dataSize];
                        [wav appendBytes:"RIFF" length:4];
                        [wav appendBytes:&riffSize length:4];
                        [wav appendBytes:"WAVEfmt " length:8];
                        [wav appendBytes:&fmtSize length:4];
                        [wav appendBytes:&audioFmt length:2];
                        [wav appendBytes:&numCh length:2];
                        [wav appendBytes:&sampleRate length:4];
                        [wav appendBytes:&byteRate length:4];
                        [wav appendBytes:&blockAlign length:2];
                        [wav appendBytes:&bitsPerSample length:2];
                        [wav appendBytes:"data" length:4];
                        [wav appendBytes:&dataSize length:4];
                        [wav appendData:pcm];
                        hasAudio = [wav writeToFile:wavPath atomically:YES];
                    }
                }
            }
        }

        // Pass 3: Passthrough mux video .mov + enveloped .wav into final QuickTime .mov
        if (hasAudio) {
            AVMutableComposition *comp = [AVMutableComposition composition];
            AVURLAsset *vAsset = [AVURLAsset URLAssetWithURL:videoOnlyURL options:nil];
            AVAssetTrack *vTrack = [vAsset tracksWithMediaType:AVMediaTypeVideo].firstObject;
            AVMutableCompositionTrack *compV = [comp addMutableTrackWithMediaType:AVMediaTypeVideo preferredTrackID:kCMPersistentTrackID_Invalid];
            CMTime fullDur = CMTimeMake(totalFrames, (int32_t)fps);
            [compV insertTimeRange:CMTimeRangeMake(kCMTimeZero, fullDur) ofTrack:vTrack atTime:kCMTimeZero error:&err];

            AVURLAsset *wAsset = [AVURLAsset URLAssetWithURL:[NSURL fileURLWithPath:wavPath] options:nil];
            AVAssetTrack *wTrack = [wAsset tracksWithMediaType:AVMediaTypeAudio].firstObject;
            if (wTrack) {
                AVMutableCompositionTrack *compA = [comp addMutableTrackWithMediaType:AVMediaTypeAudio preferredTrackID:kCMPersistentTrackID_Invalid];
                [compA insertTimeRange:CMTimeRangeMake(kCMTimeZero, fullDur) ofTrack:wTrack atTime:kCMTimeZero error:&err];
            }

            AVAssetExportSession *exporter = [[AVAssetExportSession alloc] initWithAsset:comp presetName:AVAssetExportPresetPassthrough];
            exporter.outputURL = [NSURL fileURLWithPath:finalMp4Path];
            exporter.outputFileType = AVFileTypeQuickTimeMovie;
            dispatch_semaphore_t expSem = dispatch_semaphore_create(0);
            [exporter exportAsynchronouslyWithCompletionHandler:^{
                dispatch_semaphore_signal(expSem);
            }];
            dispatch_semaphore_wait(expSem, DISPATCH_TIME_FOREVER);

            [fm removeItemAtPath:videoOnlyPath error:nil];
            [fm removeItemAtPath:wavPath error:nil];

            if (exporter.status != AVAssetExportSessionStatusCompleted) {
                fprintf(stderr, "Passthrough mux failed: %s\n", exporter.error.description.UTF8String);
                return 1;
            }
        } else {
            [fm moveItemAtPath:videoOnlyPath toPath:finalMp4Path error:nil];
        }

        printf("RENDER_OK %s (%ldx%ld @ %ldfps, %.2fs)\n", finalMp4Path.UTF8String, (long)W, (long)H, (long)fps, totalSec);
        return 0;
    }
}
