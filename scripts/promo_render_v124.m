// Universal macOS CoreGraphics + CoreImage + AppKit + ImageIO + AVFoundation compositor
// for 《再开一局》 V1 (58s), V2 (22s), and V4 (45s) promo trailers.
// Supports:
//  - Segment kinds: "clip", "image", "titlecard", "endcard"
//  - Per-segment zoom/pan, easeMode, flashIn, fadeInDur/fadeOutDur (black dip / smooth entry)
//  - CoreImage CISharpenLuminance on zoomed segments + 0.92 JPEG quality
//  - Multi-track BGM crossfading (bgmTracks) + synthesized transient SFX cues

#import <Foundation/Foundation.h>
#import <AVFoundation/AVFoundation.h>
#import <CoreGraphics/CoreGraphics.h>
#import <CoreMedia/CoreMedia.h>
#import <CoreImage/CoreImage.h>
#import <ImageIO/ImageIO.h>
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
    if (!path || path.length == 0) return NULL;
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
    para.lineSpacing = 6.0;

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

    NSRect bounds = [text boundingRectWithSize:NSMakeSize(maxWidth, 500)
                                       options:NSStringDrawingUsesLineFragmentOrigin | NSStringDrawingUsesFontLeading
                                    attributes:fillAttrs];
    CGFloat w = ceil(bounds.size.width) + 28.0;
    CGFloat h = ceil(bounds.size.height) + 16.0;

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
    CGContextSetRGBFillColor(ctx, 11.0/255.0, 26.0/255.0, 20.0/255.0, 1.0);
    CGContextFillRect(ctx, CGRectMake(0, 0, W, H));

    CGContextSaveGState(ctx);
    CGContextSetRGBFillColor(ctx, 20.0/255.0, 44.0/255.0, 34.0/255.0, 0.35);
    CGFloat stripeW = 28.0;
    CGFloat shift = fmod(t * 20.0, stripeW * 2.0);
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
    CGContextSetRGBStrokeColor(ctx, 244.0/255.0, 239.0/255.0, 228.0/255.0, 0.24);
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

static void DrawSubtitleOverlay(CGContextRef ctx, NSString *text, NSString *colorHex, CGFloat W, CGFloat H, CGFloat baseY, CGFloat maxWidth, CGFloat fontSize, CGFloat localT, BOOL coverBottomBar, BOOL centeredMode) {
    if (!text || text.length == 0) return;

    if (!centeredMode) {
        CGColorSpaceRef cs = CGColorSpaceCreateDeviceRGB();
        CGFloat locs[2] = {0.0, 1.0};
        CGFloat scrimH = coverBottomBar ? 215.0 : 175.0;
        CGFloat topAlpha = coverBottomBar ? 0.92 : 0.84;
        CGFloat comps[8] = {
            0.03, 0.06, 0.05, topAlpha,
            0.03, 0.06, 0.05, 0.0
        };
        CGGradientRef grad = CGGradientCreateWithColorComponents(cs, comps, locs, 2);
        CGContextDrawLinearGradient(ctx, grad, CGPointMake(0, 0), CGPointMake(0, baseY + scrimH), 0);
        CGGradientRelease(grad);
        CGColorSpaceRelease(cs);
    }

    CGFloat pop = 0.88 + 0.12 * EaseOutBack(localT / 0.22);
    NSColor *fillCol = HexColor(colorHex.length > 0 ? colorHex : @"#F4EFE4", 1.0);
    CGFloat cy = centeredMode ? (H * 0.50) : (baseY + 42.0);
    DrawCenteredText(text, W * 0.5, cy, maxWidth, fontSize, fillCol, HexColor(@"#07100C", 1.0), 8.0, pop);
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

static BOOL MixAudioTracksToWav(NSArray<NSDictionary *> *bgmTracks,
                                NSArray<NSDictionary *> *sfxCues,
                                double totalSec,
                                NSString *wavPath) {
    const int64_t sampleRate = 48000;
    int64_t totalSamples = (int64_t)llround(totalSec * (double)sampleRate);
    float *mixL = (float *)calloc((size_t)totalSamples, sizeof(float));
    float *mixR = (float *)calloc((size_t)totalSamples, sizeof(float));
    if (!mixL || !mixR) {
        free(mixL); free(mixR);
        return NO;
    }

    NSFileManager *fm = [NSFileManager defaultManager];
    NSDictionary *readSettings = @{
        AVFormatIDKey: @(kAudioFormatLinearPCM),
        AVSampleRateKey: @(sampleRate),
        AVNumberOfChannelsKey: @(2),
        AVLinearPCMBitDepthKey: @(16),
        AVLinearPCMIsFloatKey: @NO,
        AVLinearPCMIsBigEndianKey: @NO,
        AVLinearPCMIsNonInterleaved: @NO,
    };

    for (NSDictionary *trk in bgmTracks) {
        NSString *p = trk[@"path"];
        if (!p || ![fm fileExistsAtPath:p]) continue;
        double startSec = [trk[@"start"] doubleValue];
        double endSec = [trk[@"end"] doubleValue];
        double offsetSec = [trk[@"offsetSec"] doubleValue];
        double fadeIn = trk[@"fadeIn"] ? [trk[@"fadeIn"] doubleValue] : 0.6;
        double fadeOut = trk[@"fadeOut"] ? [trk[@"fadeOut"] doubleValue] : 1.0;
        double gain = trk[@"gain"] ? [trk[@"gain"] doubleValue] : 0.80;
        double dur = MAX(0.0, endSec - startSec);
        if (dur <= 0.01) continue;

        AVURLAsset *asset = [AVURLAsset URLAssetWithURL:[NSURL fileURLWithPath:p] options:nil];
        AVAssetTrack *aTrack = [asset tracksWithMediaType:AVMediaTypeAudio].firstObject;
        if (!aTrack) continue;

        NSError *err = nil;
        AVAssetReader *reader = [[AVAssetReader alloc] initWithAsset:asset error:&err];
        if (!reader) continue;
        reader.timeRange = CMTimeRangeMake(CMTimeMakeWithSeconds(offsetSec, (int32_t)sampleRate),
                                           CMTimeMakeWithSeconds(dur, (int32_t)sampleRate));
        AVAssetReaderTrackOutput *out = [AVAssetReaderTrackOutput assetReaderTrackOutputWithTrack:aTrack outputSettings:readSettings];
        if (![reader canAddOutput:out]) continue;
        [reader addOutput:out];
        if (![reader startReading]) continue;

        int64_t destStart = (int64_t)llround(startSec * (double)sampleRate);
        int64_t localCursor = 0;
        while (reader.status == AVAssetReaderStatusReading) {
            CMSampleBufferRef sb = [out copyNextSampleBuffer];
            if (!sb) break;
            CMBlockBufferRef bb = CMSampleBufferGetDataBuffer(sb);
            if (bb) {
                size_t len = 0;
                char *ptr = NULL;
                if (CMBlockBufferGetDataPointer(bb, 0, NULL, &len, &ptr) == kCMBlockBufferNoErr && ptr) {
                    const int16_t *samples = (const int16_t *)ptr;
                    size_t nFrames = len / (2 * sizeof(int16_t));
                    for (size_t i = 0; i < nFrames; i++) {
                        int64_t pos = destStart + localCursor + (int64_t)i;
                        if (pos < 0 || pos >= totalSamples) continue;
                        double localT = (double)(localCursor + (int64_t)i) / (double)sampleRate;
                        double env = 1.0;
                        if (fadeIn > 0.001 && localT < fadeIn) env *= (localT / fadeIn);
                        if (fadeOut > 0.001 && localT > dur - fadeOut) env *= MAX(0.0, (dur - localT) / fadeOut);
                        double g = gain * env;
                        mixL[pos] += (float)((samples[i * 2] / 32767.0) * g);
                        mixR[pos] += (float)((samples[i * 2 + 1] / 32767.0) * g);
                    }
                    localCursor += (int64_t)nFrames;
                }
            }
            CFRelease(sb);
        }
    }

    // Add synthesized transient SFX cues (capped safely below -6 dB)
    for (NSDictionary *cue in sfxCues) {
        double ct = [cue[@"t"] doubleValue];
        NSString *type = cue[@"type"] ?: @"slam";
        int64_t startIdx = (int64_t)llround(ct * (double)sampleRate);
        int64_t lenSamples = (int64_t)llround(0.40 * (double)sampleRate);
        for (int64_t i = 0; i < lenSamples; i++) {
            int64_t pos = startIdx + i;
            if (pos < 0 || pos >= totalSamples) continue;
            double dt = (double)i / (double)sampleRate;
            double v = 0.0;
            if ([type isEqualToString:@"drop"] || [type isEqualToString:@"slam"]) {
                double env = exp(-dt * 13.0);
                double freq = 92.0 - 52.0 * (dt / 0.40);
                v = sin(2.0 * M_PI * freq * dt) * env * 0.36;
            } else if ([type isEqualToString:@"card"]) {
                double env = exp(-dt * 40.0);
                v = sin(2.0 * M_PI * 520.0 * dt) * env * 0.24;
            } else if ([type isEqualToString:@"chime"]) {
                double env = exp(-dt * 8.0);
                v = (sin(2.0 * M_PI * 440.0 * dt) * 0.14 + sin(2.0 * M_PI * 660.0 * dt) * 0.10) * env;
            }
            mixL[pos] += (float)v;
            mixR[pos] += (float)v;
        }
    }

    // Global 1.5s tail fade-out + convert to 16-bit PCM WAV
    uint32_t dataSize = (uint32_t)(totalSamples * 4);
    NSMutableData *wav = [NSMutableData dataWithCapacity:44 + dataSize];
    uint32_t riffSize = 36 + dataSize;
    uint32_t fmtSize = 16;
    uint16_t audioFmt = 1, numCh = 2, blockAlign = 4, bitsPerSample = 16;
    uint32_t sr = (uint32_t)sampleRate, byteRate = sr * 4;
    [wav appendBytes:"RIFF" length:4];
    [wav appendBytes:&riffSize length:4];
    [wav appendBytes:"WAVEfmt " length:8];
    [wav appendBytes:&fmtSize length:4];
    [wav appendBytes:&audioFmt length:2];
    [wav appendBytes:&numCh length:2];
    [wav appendBytes:&sr length:4];
    [wav appendBytes:&byteRate length:4];
    [wav appendBytes:&blockAlign length:2];
    [wav appendBytes:&bitsPerSample length:2];
    [wav appendBytes:"data" length:4];
    [wav appendBytes:&dataSize length:4];

    int16_t *pcm = (int16_t *)malloc(dataSize);
    if (!pcm) { free(mixL); free(mixR); return NO; }
    for (int64_t i = 0; i < totalSamples; i++) {
        double t = (double)i / (double)sampleRate;
        double tail = (t > totalSec - 1.5) ? MAX(0.0, (totalSec - t) / 1.5) : 1.0;
        double l = mixL[i] * tail;
        double r = mixR[i] * tail;
        if (l > 0.94) l = 0.94; if (l < -0.94) l = -0.94;
        if (r > 0.94) r = 0.94; if (r < -0.94) r = -0.94;
        pcm[i * 2] = (int16_t)llround(l * 32767.0);
        pcm[i * 2 + 1] = (int16_t)llround(r * 32767.0);
    }
    [wav appendBytes:pcm length:dataSize];
    free(pcm);
    free(mixL);
    free(mixR);
    return [wav writeToFile:wavPath atomically:YES];
}

int main(int argc, const char * argv[]) {
    @autoreleasepool {
        if (argc < 2) {
            fprintf(stderr, "Usage: promo_render_v124 <config.json>\n");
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
        NSArray<NSDictionary *> *bgmTracks = cfg[@"bgmTracks"];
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

                if ([kind isEqualToString:@"clip"] || [kind isEqualToString:@"image"]) {
                    CGImageRef frameImg = NULL;
                    if ([kind isEqualToString:@"clip"]) {
                        NSArray<NSString *> *files = frameCache[seg[@"framesDir"]];
                        if (files.count > 0) {
                            double srcStart = seg[@"srcStart"] ? [seg[@"srcStart"] doubleValue] : 0.0;
                            double srcEnd = seg[@"srcEnd"] ? [seg[@"srcEnd"] doubleValue] : ((double)files.count / (double)fps);
                            double srcT = srcStart + (srcEnd - srcStart) * progress;
                            NSInteger idx = (NSInteger)floor(srcT * fps);
                            if (idx >= (NSInteger)files.count) idx = files.count - 1;
                            if (idx < 0) idx = 0;
                            frameImg = LoadImage(files[idx]);
                        }
                    } else {
                        frameImg = LoadImage(seg[@"imagePath"]);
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

                    if (seg[@"stampText"]) {
                        NSString *stamp = seg[@"stampText"];
                        CGFloat sPop = 0.88 + 0.12 * EaseOutBack(localT / 0.25);
                        CGFloat sy = isVertical ? (H * 0.52) : (H * 0.54);
                        DrawCenteredText(stamp, W * 0.5, sy, W - 120, isVertical ? 54.0 : 62.0,
                                         HexColor(@"#C8F230", 1.0), HexColor(@"#060D0A", 1.0), 10.0, sPop);
                    }

                    if ([seg[@"flashIn"] boolValue] && localT < 0.16) {
                        CGFloat alpha = (1.0 - localT / 0.16) * 0.65;
                        CGContextSetRGBFillColor(ctx, 1, 1, 1, alpha);
                        CGContextFillRect(ctx, CGRectMake(0, 0, W, H));
                    }

                    double fadeInDur = seg[@"fadeInDur"] ? [seg[@"fadeInDur"] doubleValue] : 0.0;
                    if (fadeInDur > 0.01 && localT < fadeInDur) {
                        CGFloat fa = 1.0 - Clamp01(localT / fadeInDur);
                        CGContextSetRGBFillColor(ctx, 5.0/255.0, 12.0/255.0, 9.0/255.0, fa);
                        CGContextFillRect(ctx, CGRectMake(0, 0, W, H));
                    }
                    double fadeOutDur = seg[@"fadeOutDur"] ? [seg[@"fadeOutDur"] doubleValue] : 0.0;
                    if (fadeOutDur > 0.01 && localT > segDur - fadeOutDur) {
                        CGFloat fa = Clamp01((localT - (segDur - fadeOutDur)) / fadeOutDur);
                        CGContextSetRGBFillColor(ctx, 5.0/255.0, 12.0/255.0, 9.0/255.0, fa);
                        CGContextFillRect(ctx, CGRectMake(0, 0, W, H));
                    }

                    if (frameImg) CGImageRelease(frameImg);
                } else if ([kind isEqualToString:@"titlecard"]) {
                    DrawPitchPrintBackdrop(ctx, W, H, t);
                    NSString *titleText = seg[@"titleText"] ?: @"";
                    NSString *subText = seg[@"subText"] ?: @"";
                    CGFloat pop = 0.90 + 0.10 * EaseOutCubic(localT / 0.45);
                    DrawCenteredText(titleText, W * 0.5, H * 0.52, W - 100, isVertical ? 60.0 : 68.0,
                                     HexColor(@"#F4EFE4", 1.0), HexColor(@"#060D0A", 1.0), 8.0, pop);
                    if (subText.length > 0) {
                        DrawCenteredText(subText, W * 0.5, H * 0.42, W - 120, isVertical ? 30.0 : 34.0,
                                         HexColor(@"#D8A842", 1.0), HexColor(@"#060D0A", 1.0), 5.0, 1.0);
                    }
                    if (localT < 0.35) {
                        CGFloat fa = 1.0 - Clamp01(localT / 0.35);
                        CGContextSetRGBFillColor(ctx, 4.0/255.0, 10.0/255.0, 8.0/255.0, fa);
                        CGContextFillRect(ctx, CGRectMake(0, 0, W, H));
                    } else if (localT > segDur - 0.35) {
                        CGFloat fa = Clamp01((localT - (segDur - 0.35)) / 0.35);
                        CGContextSetRGBFillColor(ctx, 4.0/255.0, 10.0/255.0, 8.0/255.0, fa);
                        CGContextFillRect(ctx, CGRectMake(0, 0, W, H));
                    }
                } else if ([kind isEqualToString:@"endcard"]) {
                    NSArray<NSString *> *files = frameCache[seg[@"framesDir"]];
                    if (files.count > 0) {
                        CGImageRef bgImg = LoadImage(files.lastObject);
                        if (bgImg) {
                            DrawZoomedImage(ctx, bgImg, CGRectMake(0, 0, W, H), 1.04, 0.5, 0.5);
                            CGImageRelease(bgImg);
                        }
                        CGContextSetRGBFillColor(ctx, 8.0/255.0, 20.0/255.0, 15.0/255.0, 0.80);
                        CGContextFillRect(ctx, CGRectMake(0, 0, W, H));
                    } else {
                        DrawPitchPrintBackdrop(ctx, W, H, t);
                    }

                    CGFloat slam = EaseOutBack(localT / 0.34);
                    CGFloat scale = 1.35 - 0.35 * slam;
                    CGFloat shakeX = 0, shakeY = 0;
                    if (localT >= 0.24 && localT < 0.48) {
                        CGFloat decay = 1.0 - (localT - 0.24) / 0.24;
                        shakeX = sin(localT * 95.0) * 6.0 * decay;
                        shakeY = cos(localT * 115.0) * 4.5 * decay;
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
                        NSString *col = sub[@"color"] ?: @"#F4EFE4";
                        BOOL coverBottom = [sub[@"coverBottom"] boolValue];
                        BOOL centeredMode = [sub[@"position"] isEqualToString:@"center"];
                        CGFloat fSize = sub[@"fontSize"] ? [sub[@"fontSize"] doubleValue] : (isVertical ? 40.0 : 44.0);
                        CGFloat baseY = isVertical ? 132.0 : (coverBottom ? 36.0 : 44.0);
                        CGFloat maxW = isVertical ? (W - 68.0) : 1120.0;
                        DrawSubtitleOverlay(ctx, text, col, W, H, baseY, maxW, fSize, t - s0, coverBottom, centeredMode);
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

        NSString *wavPath = [videoOnlyPath stringByAppendingString:@".wav"];
        [fm removeItemAtPath:wavPath error:nil];
        BOOL hasAudio = MixAudioTracksToWav(bgmTracks, sfxCues, totalSec, wavPath);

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
