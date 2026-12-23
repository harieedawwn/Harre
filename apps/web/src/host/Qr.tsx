import qrcode from "qrcode-generator";

/** Always dark on white, also in the dark theme: that is what phone cameras read best. Fills its box unless `size` is given. */
export function Qr({ text, size }: { text: string; size?: number }) {
  const q = qrcode(0, "M");
  q.addData(text);
  q.make();
  const svg = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  return <div role="img" aria-label={text} style={{ width: size ?? "100%", height: size, aspectRatio: "1", background: "white", lineHeight: 0 }} dangerouslySetInnerHTML={{ __html: svg }} />;
}
