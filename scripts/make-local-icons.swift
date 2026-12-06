// Draws the "ALS Ally" app's artwork (issue #94): the header's heart mark and the "ALS Ally"
// wordmark in Libre Baskerville, #2D5A6B on the app's #F4F1EC. Run from alsli-mobile on a Mac:
//
//   swift scripts/make-local-icons.swift [--no-wordmark-launcher]
//
// It needs nothing beyond macOS (CoreGraphics, CoreText) and the Libre Baskerville file the app
// already ships. The PNGs it writes are committed, so this script only runs when the art changes.
// It is not part of the app: Metro never sees it.
//
//   assets/icon.local.png                      1024, opaque       launcher (legacy) and store icon source
//   assets/play-icon.local.png                 512x512, opaque    Google Play listing icon
//   assets/android-icon-foreground.local.png   adaptive foreground, mark inside the 66 dp safe zone
//   assets/android-icon-monochrome.local.png   themed icon: the same shape, one colour
//   assets/splash-icon.local.png               splash, transparent
//   assets/splash-icon.png                     the connected app's splash: the heart alone, transparent
//
// With --no-wordmark-launcher the adaptive foreground and the monochrome icon carry the heart only
// (bigger); the full icon, the Play icon and the splash keep the wordmark.
import CoreGraphics
import CoreText
import Foundation
import ImageIO
import UniformTypeIdentifiers

let primary = CGColor(red: 0x2D / 255, green: 0x5A / 255, blue: 0x6B / 255, alpha: 1)
let background = CGColor(red: 0xF4 / 255, green: 0xF1 / 255, blue: 0xEC / 255, alpha: 1)
let black = CGColor(red: 0, green: 0, blue: 0, alpha: 1)
let fontPath =
  "node_modules/@expo-google-fonts/libre-baskerville/400Regular/LibreBaskerville_400Regular.ttf"
let wordmarkFree = CommandLine.arguments.contains("--no-wordmark-launcher")

// Ionicons "heart-outline" (the header's icon), 512 x 512 units, y down.
func heartPath() -> CGPath {
  let p = CGMutablePath()
  p.move(to: CGPoint(x: 352.92, y: 80))
  p.addCurve(to: CGPoint(x: 256, y: 144), control1: CGPoint(x: 288, y: 80), control2: CGPoint(x: 256, y: 144))
  p.addCurve(to: CGPoint(x: 159.08, y: 80), control1: CGPoint(x: 256, y: 144), control2: CGPoint(x: 224, y: 80))
  p.addCurve(to: CGPoint(x: 64, y: 176.81), control1: CGPoint(x: 106.32, y: 80), control2: CGPoint(x: 64.54, y: 124.14))
  p.addCurve(to: CGPoint(x: 247, y: 429.23), control1: CGPoint(x: 62.9, y: 286.14), control2: CGPoint(x: 150.73, y: 363.89))
  p.addQuadCurve(to: CGPoint(x: 265, y: 429.23), control: CGPoint(x: 256, y: 434.8))
  p.addCurve(to: CGPoint(x: 448, y: 176.81), control1: CGPoint(x: 361.26, y: 363.89), control2: CGPoint(x: 449.09, y: 286.14))
  p.addCurve(to: CGPoint(x: 352.92, y: 80), control1: CGPoint(x: 447.46, y: 124.14), control2: CGPoint(x: 405.68, y: 80))
  p.closeSubpath()
  return p
}

func wordmarkLine() -> CTLine {
  let url = URL(fileURLWithPath: fontPath)
  guard let descriptors = CTFontManagerCreateFontDescriptorsFromURL(url as CFURL) as? [CTFontDescriptor],
    let descriptor = descriptors.first
  else { fatalError("cannot read \(fontPath); run from alsli-mobile after npm install") }
  let font = CTFontCreateWithFontDescriptor(descriptor, 200, nil)
  let attributes: [NSAttributedString.Key: Any] = [
    NSAttributedString.Key(kCTFontAttributeName as String): font,
    NSAttributedString.Key(kCTForegroundColorFromContextAttributeName as String): true,
    NSAttributedString.Key(kCTKernAttributeName as String): 6,
  ]
  return CTLineCreateWithAttributedString(NSAttributedString(string: "ALS Ally", attributes: attributes))
}

// Draws the mark centred on (size/2, size/2). `scale` 1 is the full-icon size: the heart 440
// wide, the wordmark below it (or the heart alone, bigger, with `wordmark` false).
func drawMark(_ ctx: CGContext, size: CGFloat, scale: CGFloat, wordmark: Bool, color: CGColor) {
  ctx.saveGState()
  ctx.translateBy(x: size / 2, y: size / 2)
  ctx.scaleBy(x: scale * size / 1024, y: scale * size / 1024)
  ctx.setStrokeColor(color)
  ctx.setFillColor(color)
  ctx.setLineWidth(34)
  ctx.setLineCap(.round)
  ctx.setLineJoin(.round)

  // Work in a y-up space centred on the content: the heart's drawn y-down, so flip when placing.
  let heartScale: CGFloat = wordmark ? 1.12 : 1.9
  let line = wordmarkLine()
  let bounds = CTLineGetBoundsWithOptions(line, .useGlyphPathBounds)
  let heartW = 384 * heartScale
  let heartH = 356 * heartScale
  let gap: CGFloat = 54
  let total = wordmark ? heartH + gap + bounds.height : heartH
  let top = total / 2  // y-up coordinate of the content's top edge

  // Heart: path box x 64...448, y 80...436 (y down) mapped under `top`.
  ctx.saveGState()
  ctx.translateBy(x: -(64 + 192) * heartScale, y: top + 80 * heartScale)
  ctx.scaleBy(x: heartScale, y: -heartScale)
  ctx.addPath(heartPath())
  ctx.strokePath()
  ctx.restoreGState()

  if wordmark {
    let baseline = top - heartH - gap - bounds.height - bounds.minY
    ctx.textPosition = CGPoint(x: -bounds.width / 2 - bounds.minX, y: baseline)
    ctx.saveGState()
    CTLineDraw(line, ctx)
    ctx.restoreGState()
  }
  ctx.restoreGState()
}

func render(_ file: String, size: Int, fill: CGColor?, scale: CGFloat, wordmark: Bool, color: CGColor) {
  let space = CGColorSpace(name: CGColorSpace.sRGB)!
  let info = (fill == nil ? CGImageAlphaInfo.premultipliedLast : CGImageAlphaInfo.noneSkipLast).rawValue
  let ctx = CGContext(
    data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0, space: space, bitmapInfo: info)!
  ctx.setShouldAntialias(true)
  ctx.setAllowsFontSmoothing(false)
  if let fill = fill {
    ctx.setFillColor(fill)
    ctx.fill(CGRect(x: 0, y: 0, width: size, height: size))
  }
  drawMark(ctx, size: CGFloat(size), scale: scale, wordmark: wordmark, color: color)
  let url = URL(fileURLWithPath: file) as CFURL
  let dest = CGImageDestinationCreateWithURL(url, UTType.png.identifier as CFString, 1, nil)!
  CGImageDestinationAddImage(dest, ctx.makeImage()!, nil)
  guard CGImageDestinationFinalize(dest) else { fatalError("cannot write \(file)") }
  print("wrote \(file)")
}

// Adaptive icons are 108 dp with only the central 66 dp guaranteed visible (a circle at worst), so
// the mark is scaled to fit inside it. The heart-only mark is bigger because it has no wordmark.
let adaptiveScale: CGFloat = wordmarkFree ? 0.7 : 0.68

render("assets/icon.local.png", size: 1024, fill: background, scale: 0.88, wordmark: true, color: primary)
render("assets/play-icon.local.png", size: 512, fill: background, scale: 0.88, wordmark: true, color: primary)
render(
  "assets/android-icon-foreground.local.png", size: 1024, fill: nil, scale: adaptiveScale,
  wordmark: !wordmarkFree, color: primary)
render(
  "assets/android-icon-monochrome.local.png", size: 1024, fill: nil, scale: adaptiveScale,
  wordmark: !wordmarkFree, color: black)
render("assets/splash-icon.local.png", size: 1024, fill: nil, scale: 0.9, wordmark: true, color: primary)
// The connected app's splash (issue #134): the heart alone, no wordmark, so no old name is drawn in it.
render("assets/splash-icon.png", size: 1024, fill: nil, scale: 0.9, wordmark: false, color: primary)
