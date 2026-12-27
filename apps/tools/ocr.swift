// The text a screenshot shows, a line each: ocr FILE.png
import Foundation
import Vision
let r = VNRecognizeTextRequest()
r.recognitionLanguages = ["ja-JP", "en-US"]
r.usesLanguageCorrection = false
try VNImageRequestHandler(url: URL(fileURLWithPath: CommandLine.arguments[1])).perform([r])
for o in r.results ?? [] { if let t = o.topCandidates(1).first { print(t.string) } }
