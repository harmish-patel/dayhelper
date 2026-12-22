// Draws DayHelper's artwork from scripts/icon.svg, a sunrise over an open journal. Run from the
// repo root on a Mac:
//
//   swift scripts/make-icons.swift
//
// It needs nothing beyond macOS, which draws the SVG itself. The PNGs it writes are committed, so
// this script only runs when the art changes. It is not part of the app: Metro never sees it.
//
//   assets/icon.png                      1024, opaque       iOS and store icon: the SVG as it is
//   assets/icon.dev.png, .preview.png    1024, opaque       the same with a DEV or PRE badge
//   assets/play-icon.png                 512, opaque        Google Play listing icon
//   assets/favicon.png                   48, round corners
//   assets/android-icon-foreground*.png  adaptive foreground, inside the 66 dp safe zone
//   assets/android-icon-monochrome*.png  themed icon: the same shape, one colour
//   assets/splash-icon*.png              splash, transparent
//   assets/logo.png, @2x, @3x            the mark in the header and on About, transparent
import AppKit

let primary = "#2D5A6B"
let cream = "#F4F1EC"
let devBadge = (text: "DEV", colour: "#F08C00")
let previewBadge = (text: "PRE", colour: "#7C4DFF")

// The SVG is one background <rect> followed by the mark in cream. All its units are 1024 square.
let source = try! String(contentsOfFile: "scripts/icon.svg", encoding: .utf8)
let rect = source.range(of: "<rect [^>]*/>", options: .regularExpression)!
let markOnly = source.replacingCharacters(in: rect, with: "")
// The middle of the mark's bounding box, and the box's longer side.
let markCentre = CGPoint(x: 512, y: 548)
let markSide: CGFloat = 608

func colour(_ hex: String) -> NSColor {
  let v = Int(hex.dropFirst(), radix: 16)!
  return NSColor(
    srgbRed: CGFloat(v >> 16) / 255, green: CGFloat(v >> 8 & 0xFF) / 255,
    blue: CGFloat(v & 0xFF) / 255, alpha: 1)
}

func svg(_ text: String) -> NSImage { NSImage(data: Data(text.utf8))! }

// `centreY` and `scale` are in the SVG's units, y down; the mark is centred across.
func drawMark(_ hex: String, centreY: CGFloat, scale: CGFloat) {
  svg(markOnly.replacingOccurrences(of: cream, with: hex)).draw(
    in: CGRect(
      x: 512 - markCentre.x * scale, y: (1024 - centreY) - (1024 - markCentre.y) * scale,
      width: 1024 * scale, height: 1024 * scale))
}

// The pill under the mark that tells a dev or preview build from the store build.
func drawBadge(_ badge: (text: String, colour: String)) {
  colour(badge.colour).setFill()
  NSBezierPath(
    roundedRect: CGRect(x: 352, y: 1024 - 806, width: 320, height: 116), xRadius: 58, yRadius: 58
  ).fill()
  let text = NSAttributedString(
    string: badge.text,
    attributes: [
      .font: NSFont(name: "Helvetica-Bold", size: 76)!, .foregroundColor: NSColor.white, .kern: 3,
    ])
  let font = NSFont(name: "Helvetica-Bold", size: 76)!
  // `draw(at:)` takes the bottom of the line; the capitals are centred on the pill.
  text.draw(
    at: CGPoint(
      x: 512 - (text.size().width - 3) / 2, y: 1024 - 748 - font.capHeight / 2 + font.descender))
}

// Runs `draw` on a canvas of `size` pixels measured in the SVG's 1024 units.
func render(_ file: String, size: Int, opaque: Bool = false, draw: () -> Void) {
  let space = CGColorSpace(name: CGColorSpace.sRGB)!
  let info = (opaque ? CGImageAlphaInfo.noneSkipLast : CGImageAlphaInfo.premultipliedLast).rawValue
  let ctx = CGContext(
    data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0, space: space,
    bitmapInfo: info)!
  ctx.scaleBy(x: CGFloat(size) / 1024, y: CGFloat(size) / 1024)
  NSGraphicsContext.current = NSGraphicsContext(cgContext: ctx, flipped: false)
  draw()
  let url = URL(fileURLWithPath: file) as CFURL
  let dest = CGImageDestinationCreateWithURL(url, "public.png" as CFString, 1, nil)!
  CGImageDestinationAddImage(dest, ctx.makeImage()!, nil)
  guard CGImageDestinationFinalize(dest) else { fatalError("cannot write \(file)") }
  print("wrote \(file)")
}

let whole = CGRect(x: 0, y: 0, width: 1024, height: 1024)

render("assets/icon.png", size: 1024, opaque: true) { svg(source).draw(in: whole) }
render("assets/play-icon.png", size: 512, opaque: true) { svg(source).draw(in: whole) }
render("assets/favicon.png", size: 48) {
  NSBezierPath(roundedRect: whole, xRadius: 213, yRadius: 213).addClip()
  svg(source).draw(in: whole)
}

// With a badge the mark is smaller and higher, to leave the badge clear of the journal.
func drawBadged(_ badge: (text: String, colour: String)) {
  drawMark(cream, centreY: 430, scale: 0.757)
  drawBadge(badge)
}
for (name, badge) in [("dev", devBadge), ("preview", previewBadge)] {
  render("assets/icon.\(name).png", size: 1024, opaque: true) {
    colour(primary).setFill()
    whole.fill()
    drawBadged(badge)
  }
  // Android draws the background colour itself (app.config.js).
  render("assets/android-icon-foreground.\(name).png", size: 1024) { drawBadged(badge) }
}

// Adaptive icons are 108 dp with only the central 66 dp guaranteed visible (a circle at worst), so
// the mark is scaled to fit inside it.
let adaptive: CGFloat = 0.76
render("assets/android-icon-foreground.png", size: 1024) {
  drawMark(cream, centreY: 512, scale: adaptive)
}
for file in ["android-icon-monochrome.png", "android-icon-monochrome.store.png"] {
  render("assets/\(file)", size: 1024) { drawMark("#000000", centreY: 512, scale: adaptive) }
}

// The splash and the in-app logo sit on the app's cream background, so the mark is in the primary.
for file in ["splash-icon.png", "splash-icon.store.png"] {
  render("assets/\(file)", size: 1024) { drawMark(primary, centreY: 512, scale: 1.2) }
}
for (suffix, size) in [("", 64), ("@2x", 128), ("@3x", 192)] {
  render("assets/logo\(suffix).png", size: size) {
    drawMark(primary, centreY: 512, scale: 1024 / markSide)
  }
}
