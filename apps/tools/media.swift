// Makes the photos of item 36 and the film of item 35: media.swift OUTDIR
import AVFoundation
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers
let out = URL(fileURLWithPath: CommandLine.arguments[1])
func picture(_ w: Int, _ h: Int, _ paint: (CGContext) -> Void) -> CGImage {
    let c = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)!
    paint(c)
    return c.makeImage()!
}
func photo(_ name: String, _ w: Int, _ h: Int, _ orientation: Int) {
    let i = picture(w, h) { c in
        c.setFillColor(CGColor(red: 0.2, green: 0.5, blue: 0.7, alpha: 1)); c.fill(CGRect(x: 0, y: 0, width: w, height: h))
        c.setFillColor(CGColor(red: 1, green: 0.8, blue: 0.2, alpha: 1)); c.fillEllipse(in: CGRect(x: w / 8, y: h / 2, width: w / 4, height: w / 4))
    }
    let d = CGImageDestinationCreateWithURL(out.appendingPathComponent(name) as CFURL, UTType.jpeg.identifier as CFString, 1, nil)!
    CGImageDestinationAddImage(d, i, [kCGImagePropertyOrientation: orientation, kCGImageDestinationLossyCompressionQuality: 0.6] as CFDictionary)
    guard CGImageDestinationFinalize(d) else { fatalError(name) }
}
photo("portrait.jpg", 3024, 4032, 1); photo("landscape.jpg", 4032, 3024, 1); photo("turned.jpg", 4032, 3024, 6)
photo("small.jpg", 1200, 1800, 1); photo("small-swapped.jpg", 1800, 1200, 1); photo("tiny.jpg", 1000, 1000, 1)

// 30 seconds at 10 frames a second: a bar that crosses the picture, so any moment can be told from another.
let film = out.appendingPathComponent("movie.mp4"), w = 640, h = 360
try? FileManager.default.removeItem(at: film)
let writer = try AVAssetWriter(outputURL: film, fileType: .mp4)
let input = AVAssetWriterInput(mediaType: .video, outputSettings: [AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: w, AVVideoHeightKey: h,
    AVVideoCompressionPropertiesKey: [AVVideoProfileLevelKey: AVVideoProfileLevelH264BaselineAutoLevel, AVVideoMaxKeyFrameIntervalKey: 10, AVVideoAverageBitRateKey: 200_000]])
let feed = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA, kCVPixelBufferWidthKey as String: w, kCVPixelBufferHeightKey as String: h])
writer.shouldOptimizeForNetworkUse = true
writer.add(input); writer.startWriting(); writer.startSession(atSourceTime: .zero)
for f in 0..<300 {
    while !input.isReadyForMoreMediaData { usleep(2000) }
    var b: CVPixelBuffer?; CVPixelBufferPoolCreatePixelBuffer(nil, feed.pixelBufferPool!, &b)
    CVPixelBufferLockBaseAddress(b!, [])
    let c = CGContext(data: CVPixelBufferGetBaseAddress(b!), width: w, height: h, bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(b!), space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)!
    c.setFillColor(CGColor(red: 0.05, green: 0.1, blue: 0.2, alpha: 1)); c.fill(CGRect(x: 0, y: 0, width: w, height: h))
    c.setFillColor(CGColor(red: 0.26, green: 0.88, blue: 0.9, alpha: 1)); c.fill(CGRect(x: f * (w - 20) / 299, y: 120, width: 20, height: 120))
    CVPixelBufferUnlockBaseAddress(b!, [])
    feed.append(b!, withPresentationTime: CMTime(value: CMTimeValue(f), timescale: 10))
}
input.markAsFinished()
let sem = DispatchSemaphore(value: 0); writer.finishWriting { sem.signal() }; sem.wait()
guard writer.status == .completed else { fatalError("\(String(describing: writer.error))") }
