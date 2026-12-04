// Native macOS CoreGraphics + AppKit + ImageIO + AVFoundation compositor for V2 (and V1/V4 timeline)
// Sandbox-safe in-process JPEG -> QuickTime .mov (MJPEG + 48kHz PCM WAV), zero VideoToolbox IPC.
// Supports per-segment easeMode ("linear" | "easeOutCubic" | "easeOutExpo" | "snapOut"),
// timed subtitle cues, bottom gradient scrim, BGM volume envelope with Drop + fade-out,
// and synthesized transient SFX (drop boom, card snap, goal hit) capped safely below -6 dB.

#import <Foundation/Foundation.h>
#import <AVFoundation/AVFoundation.h>
#import <CoreGraphics/CoreGraphics.h>
#import <CoreMedia/CoreMedia.h>
#import <ImageIO/ImageIO.h>
#import <CoreImage/CoreImage.h>
#import <AppKit/AppKit.h>
#import <math.h>

static CIContext *SharedCIContext(void) {
    static CIContext *sCtx = nil;
    static dispatch_once_t onceToken;
    dispatch_once(&onceToken, ^{
        sCtx = [CIContext contextWithOptions:@{ kCIContextUseSoftwareRenderer: @NO }];
    });
    return sCtx;
}

static CGImageRef CreateSharpenedImage(CGImageRef src, CGFloat sharpness) {
    if (!src || sharpness <= 0.01) return NULL;
    CIImage *ci = [CIImage imageWithCGImage:src];
    CIFilter *filter = [CIFilter filterWithName:@"CISharpenLuminance"];
    if (!filter) return NULL;
    [filter setValue:ci forKey:kCIInputImageKey];
    [filter setValue:@(sharpness) forKey:kCIInputSharpnessKey];
    [filter setValue:@(1.2) forKey:kCIInputRadiusKey];
    CIImage *out = filter.outputImage;
    if (!out) return NULL;
    return [SharedCIContext() createCGImage:out fromRect:ci.extent];
}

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

static CGFloat EaseOutExpo(CGFloat t) {
    t = Clamp01(t);
    return t >= 1.0 ? 1.0 : 1.0 - pow(2.0, -10.0 * t);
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
    para.lineSpacing = 4.0;

    NSShadow *shadow = [[NSShadow alloc] init];
    shadow.shadowColor = [NSColor colorWithSRGBRed:0 green:0 blue:0 alpha:0.92];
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
    CGFloat w = ceil(bounds.size.width) + 24.0;
    CGFloat h = ceil(bounds.size.height) + 14.0;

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

    CGFloat m = 22.0;
    CGContextSetRGBStrokeColor(ctx, 244.0/255.0, 239.0/255.0, 228.0/255.0, 0.28);
    CGContextSetLineWidth(ctx, 2.0);
    CGContextStrokeRect(ctx, CGRectMake(m, m, W - m * 2, H - m * 2));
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

    // CoreGraphics origin is bottom-left; focusY is passed in top-down UI coords (0=top, 1=bottom)
    CGFloat cgFocusY = 1.0 - focusY;
    CGFloat dx = targetRect.origin.x + targetRect.size.width * 0.5 - drawW * focusX;
    CGFloat dy = targetRect.origin.y + targetRect.size.height * 0.5 - drawH * cgFocusY;

    if (dx > targetRect.origin.x) dx = targetRect.origin.x;
    if (dx + drawW < targetRect.origin.x + targetRect.size.width) dx = targetRect.origin.x + targetRect.size.width - drawW;
    if (dy > targetRect.origin.y) dy = targetRect.origin.y;
    if (dy + drawH < targetRect.origin.y + targetRect.size.height) dy = targetRect.origin.y + targetRect.size.height - drawH;

    CGImageRef drawImg = img;
    CGImageRef sharpImg = NULL;
    if (zoom > 1.12) {
        CGFloat strength = MIN(0.55, (zoom - 1.0) * 0.72);
        sharpImg = CreateSharpenedImage(img, strength);
        if (sharpImg) drawImg = sharpImg;
    }
    CGContextSaveGState(ctx);
    CGContextClipToRect(ctx, targetRect);
    CGContextSetInterpolationQuality(ctx, kCGInterpolationHigh);
    CGContextDrawImage(ctx, CGRectMake(dx, dy, drawW, drawH), drawImg);
    CGContextRestoreGState(ctx);
    if (sharpImg) CGImageRelease(sharpImg);
}

static void DrawSubtitleOverlay(CGContextRef ctx, NSString *text, NSString *colorHex, CGFloat W, CGFloat baseY, CGFloat maxWidth, CGFloat fontSize, CGFloat localT, BOOL coverBottomBar) {
    if (!text || text.length == 0) return;

    CGColorSpaceRef cs = CGColorSpaceCreateDeviceRGB();
    CGFloat locs[2] = {0.0, 1.0};
    CGFloat scrimH = coverBottomBar ? 195.0 : 165.0;
    CGFloat topAlpha = coverBottomBar ? 0.92 : 0.84;
    CGFloat comps[8] = {
        0.03, 0.07, 0.05, topAlpha,
        0.03, 0.07, 0.05, 0.0
    };
    CGGradientRef grad = CGGradientCreateWithColorComponents(cs, comps, locs, 2);
    CGContextDrawLinearGradient(ctx, grad, CGPointMake(0, 0), CGPointMake(0, baseY + scrimH), 0);
    CGGradientRelease(grad);
    CGColorSpaceRelease(cs);

    CGFloat pop = 0.86 + 0.14 * EaseOutBack(localT / 0.20);
    NSColor *fillCol = HexColor(colorHex.length > 0 ? colorHex : @"#C8F230", 1.0);
    DrawCenteredText(text, W * 0.5, baseY + 34, maxWidth, fontSize, fillCol, HexColor(@"#07100C", 1.0), 8.0, pop);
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

static double EvalBgmGain(double t, double totalSec, NSArray<NSDictionary *> *envelope) {
    if (!envelope || envelope.count == 0) {
        if (t >= totalSec - 1.5) return MAX(0.0, 1.0 - (t - (totalSec - 1.5)) / 1.5);
        return 0.85;
    }
    NSDictionary *first = envelope.firstObject;
    if (t <= [first[@"t"] doubleValue]) return [first[@"g"] doubleValue];
    for (NSUInteger i = 0; i + 1 < envelope.count; i++) {
        double t0 = [envelope[i][@"t"] doubleValue];
        double g0 = [envelope[i][@"g"] doubleValue];
        double t1 = [envelope[i + 1][@"t"] doubleValue];
        double g1 = [envelope[i + 1][@"g"] doubleValue];
        if (t >= t0 && t <= t1) {
            double p = (t1 > t0) ? (t - t0) / (t1 - t0) : 1.0;
            return g0 + (g1 - g0) * p;
        }
    }
    return [envelope.lastObject[@"g"] doubleValue];
}

int main(int argc, const char * argv[]) {
    @autoreleasepool {
        if (argc < 2) {
            fprintf(stderr, "Usage: promo_render_v2 <config.json>\n");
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
        NSString *finalMovPath = cfg[@"finalMovPath"];
        NSString *bgmPath = cfg[@"bgmPath"];
        double bgmOffsetSec = [cfg[@"bgmOffsetSec"] doubleValue];
        NSArray<NSDictionary *> *bgmEnvelope = cfg[@"bgmEnvelope"];
        NSArray<NSDictionary *> *sfxCues = cfg[@"sfxCues"];
        NSString *logoPath = cfg[@"logoPath"];
        NSString *previewDir = cfg[@"previewDir"];
        NSArray<NSNumber *> *previewTimes = cfg[@"previewTimes"];
        NSArray<NSDictionary *> *segments = cfg[@"segments"];
        NSArray<NSDictionary *> *subtitles = cfg[@"subtitles"];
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
        [fm removeItemAtPath:finalMovPath error:nil];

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
                        double srcStart = seg[@"srcStart"] ? [seg[@"srcStart"] doubleValue] : 0.0;
                        double srcEnd = seg[@"srcEnd"] ? [seg[@"srcEnd"] doubleValue] : ((double)files.count / (double)fps);
                        double srcT = srcStart + (srcEnd - srcStart) * progress;
                        NSInteger idx = (NSInteger)floor(srcT * fps);
                        if (idx >= (NSInteger)files.count) idx = files.count - 1;
                        if (idx < 0) idx = 0;
                        frameImg = LoadImage(files[idx]);
                    }

                    CGFloat z0 = seg[@"zoomStart"] ? [seg[@"zoomStart"] doubleValue] : 1.0;
                    CGFloat z1 = seg[@"zoomEnd"] ? [seg[@"zoomEnd"] doubleValue] : z0;
                    NSString *easeMode = seg[@"easeMode"] ?: @"easeOutCubic";
                    double ep = progress;
                    if ([easeMode isEqualToString:@"easeOutExpo"]) {
                        ep = EaseOutExpo(progress);
                    } else if ([easeMode isEqualToString:@"snapOut"]) {
                        double snapDur = seg[@"snapDur"] ? [seg[@"snapDur"] doubleValue] : 0.65;
                        ep = EaseOutExpo(Clamp01(localT / snapDur));
                    } else if ([easeMode isEqualToString:@"easeOutCubic"]) {
                        ep = EaseOutCubic(progress);
                    }
                    CGFloat zoom = z0 + (z1 - z0) * ep;
                    CGFloat fx = seg[@"focusX"] ? [seg[@"focusX"] doubleValue] : 0.5;
                    CGFloat fy = seg[@"focusY"] ? [seg[@"focusY"] doubleValue] : 0.5;

                    if (isVertical) {
                        DrawPitchPrintBackdrop(ctx, W, H, t);
                        DrawCenteredText(verticalHookTop, W * 0.5, H - 110, W - 70, 42,
                                         HexColor(@"#F4EFE4", 1.0), HexColor(@"#091410", 1.0), 6.0, 1.0);
                        DrawCenteredText(verticalHookSub, W * 0.5, H - 170, W - 70, 26,
                                         HexColor(@"#D8A842", 1.0), HexColor(@"#091410", 1.0), 5.0, 1.0);

                        CGRect vp = CGRectMake(24, 310, W - 48, 680);
                        CGContextSetRGBFillColor(ctx, 0, 0, 0, 0.72);
                        CGContextFillRect(ctx, CGRectOffset(vp, 8, -8));
                        CGFloat vZoom = (zoom > 1.05) ? MAX(1.0, zoom * 0.96) : zoom;
                        DrawZoomedImage(ctx, frameImg, vp, vZoom, fx, fy);
                        CGContextSetRGBStrokeColor(ctx, 244.0/255.0, 239.0/255.0, 228.0/255.0, 0.90);
                        CGContextSetLineWidth(ctx, 3.5);
                        CGContextStrokeRect(ctx, vp);
                    } else {
                        DrawZoomedImage(ctx, frameImg, CGRectMake(0, 0, W, H), zoom, fx, fy);
                    }

                    if ([seg[@"flashIn"] boolValue] && localT < 0.16) {
                        CGFloat alpha = (1.0 - localT / 0.16) * 0.70;
                        CGContextSetRGBFillColor(ctx, 1, 1, 1, alpha);
                        CGContextFillRect(ctx, CGRectMake(0, 0, W, H));
                    }

                    if (frameImg) CGImageRelease(frameImg);
                } else if ([kind isEqualToString:@"endcard"]) {
                    // Optional darkened freeze-frame background from last frame of a clip
                    NSArray<NSString *> *files = frameCache[seg[@"framesDir"]];
                    if (files.count > 0) {
                        CGImageRef bgImg = LoadImage(files.lastObject);
                        if (bgImg) {
                            DrawZoomedImage(ctx, bgImg, CGRectMake(0, 0, W, H), 1.04, 0.5, 0.5);
                            CGImageRelease(bgImg);
                        }
                        CGContextSetRGBFillColor(ctx, 8.0/255.0, 20.0/255.0, 15.0/255.0, 0.78);
                        CGContextFillRect(ctx, CGRectMake(0, 0, W, H));
                    } else {
                        DrawPitchPrintBackdrop(ctx, W, H, t);
                    }

                    CGFloat slam = EaseOutBack(localT / 0.34);
                    CGFloat scale = 1.38 - 0.38 * slam;
                    CGFloat shakeX = 0, shakeY = 0;
                    if (localT >= 0.24 && localT < 0.48) {
                        CGFloat decay = 1.0 - (localT - 0.24) / 0.24;
                        shakeX = sin(localT * 95.0) * 7.0 * decay;
                        shakeY = cos(localT * 115.0) * 5.0 * decay;
                    }

                    if (logoImg) {
                        CGFloat lw = CGImageGetWidth(logoImg);
                        CGFloat lh = CGImageGetHeight(logoImg);
                        CGFloat targetW = (isVertical ? W * 0.84 : W * 0.54) * scale;
                        CGFloat targetH = targetW * (lh / lw);
                        CGRect lRect = CGRectMake((W - targetW) * 0.5 + shakeX,
                                                  H * 0.56 - targetH * 0.5 + shakeY,
                                                  targetW, targetH);
                        CGContextSetInterpolationQuality(ctx, kCGInterpolationHigh);
                        CGContextDrawImage(ctx, lRect, logoImg);
                    }

                    if (t > totalSec - 0.50) {
                        CGFloat fa = Clamp01((t - (totalSec - 0.50)) / 0.50);
                        CGContextSetRGBFillColor(ctx, 6.0/255.0, 14.0/255.0, 11.0/255.0, fa);
                        CGContextFillRect(ctx, CGRectMake(0, 0, W, H));
                    }
                }

                // Render active timed subtitle cue
                for (NSDictionary *sub in subtitles) {
                    double s0 = [sub[@"start"] doubleValue];
                    double s1 = [sub[@"end"] doubleValue];
                    if (t >= s0 && t < s1) {
                        NSString *text = sub[@"text"];
                        NSString *col = sub[@"color"] ?: @"#C8F230";
                        BOOL coverBottom = [sub[@"coverBottom"] boolValue];
                        CGFloat fSize = sub[@"fontSize"] ? [sub[@"fontSize"] doubleValue] : (isVertical ? 44.0 : 48.0);
                        CGFloat baseY = isVertical ? 140.0 : (coverBottom ? 44.0 : 56.0);
                        CGFloat maxW = isVertical ? (W - 72.0) : 1080.0;
                        DrawSubtitleOverlay(ctx, text, col, W, baseY, maxW, fSize, t - s0, coverBottom);
                        break;
                    }
                }

                CGImageRef frameSnapshot = CGBitmapContextCreateImage(ctx);
                [NSGraphicsContext restoreGraphicsState];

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

                NSData *jpeg = EncodeJPEG(frameSnapshot, 0.92);
                CGImageRelease(frameSnapshot);
                if (!jpeg) return 1;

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
        [writer finishWritingWithCompletionHandler:^{ dispatch_semaphore_signal(writeSem); }];
        dispatch_semaphore_wait(writeSem, DISPATCH_TIME_FOREVER);

        if (writer.status != AVAssetWriterStatusCompleted) {
            fprintf(stderr, "Writer failed: %s\n", writer.error.description.UTF8String);
            return 1;
        }

        // Pass 2: Build 48kHz stereo WAV with BGM envelope + synthesized transient SFX cues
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
                                        double gain = EvalBgmGain(at, totalSec, bgmEnvelope);
                                        double sfxVal = 0.0;
                                        for (NSDictionary *cue in sfxCues) {
                                            double ct = [cue[@"t"] doubleValue];
                                            double dt = at - ct;
                                            if (dt >= 0.0 && dt < 0.35) {
                                                NSString *type = cue[@"type"];
                                                if ([type isEqualToString:@"drop"] || [type isEqualToString:@"slam"]) {
                                                    double env = exp(-dt * 14.0);
                                                    double freq = 95.0 - 55.0 * (dt / 0.35);
                                                    sfxVal += sin(2.0 * M_PI * freq * dt) * env * 0.42;
                                                } else if ([type isEqualToString:@"card"]) {
                                                    double env = exp(-dt * 42.0);
                                                    sfxVal += sin(2.0 * M_PI * 520.0 * dt) * env * 0.28;
                                                }
                                            }
                                        }
                                        double l = (samples[i * 2] / 32767.0) * gain + sfxVal;
                                        double r = (samples[i * 2 + 1] / 32767.0) * gain + sfxVal;
                                        if (l > 0.96) l = 0.96; if (l < -0.96) l = -0.96;
                                        if (r > 0.96) r = 0.96; if (r < -0.96) r = -0.96;
                                        samples[i * 2] = (int16_t)llround(l * 32767.0);
                                        samples[i * 2 + 1] = (int16_t)llround(r * 32767.0);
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

        // Pass 3: Passthrough mux video + WAV into final QuickTime .mov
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
            exporter.outputURL = [NSURL fileURLWithPath:finalMovPath];
            exporter.outputFileType = AVFileTypeQuickTimeMovie;
            dispatch_semaphore_t expSem = dispatch_semaphore_create(0);
            [exporter exportAsynchronouslyWithCompletionHandler:^{ dispatch_semaphore_signal(expSem); }];
            dispatch_semaphore_wait(expSem, DISPATCH_TIME_FOREVER);

            [fm removeItemAtPath:videoOnlyPath error:nil];
            [fm removeItemAtPath:wavPath error:nil];

            if (exporter.status != AVAssetExportSessionStatusCompleted) {
                fprintf(stderr, "Passthrough mux failed: %s\n", exporter.error.description.UTF8String);
                return 1;
            }
        } else {
            [fm moveItemAtPath:videoOnlyPath toPath:finalMovPath error:nil];
        }

        printf("RENDER_OK %s (%ldx%ld @ %ldfps, %.2fs)\n", finalMovPath.UTF8String, (long)W, (long)H, (long)fps, totalSec);
        return 0;
    }
}
