import qrcode from "qrcode-generator";

export function Qr({ text, size }: { text: string; size: number }) {
  const q = qrcode(0, "M");
  q.addData(text);
  q.make();
  const svg = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  return <div role="img" aria-label={text} style={{ width: size, height: size, background: "#fff" }} dangerouslySetInnerHTML={{ __html: svg }} />;
}
