import { PDFDocument, rgb, StandardFonts, degrees } from 'pdf-lib';

export async function watermarkPDF(pdfBytes: Uint8Array, email: string): Promise<Uint8Array> {
    const doc = await PDFDocument.load(pdfBytes);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const text = `Downloaded by ${email} — ${new Date().toISOString().slice(0, 10)}`;

    for (const page of doc.getPages()) {
        const { width, height } = page.getSize();
        const fontSize = 10;
        const textWidth = font.widthOfTextAtSize(text, fontSize);

        // Diagonal watermark centered on page
        page.drawText(text, {
            x: (width - textWidth) / 2,
            y: height / 2,
            size: fontSize,
            font,
            color: rgb(0.6, 0.6, 0.6),
            opacity: 0.35,
            rotate: degrees(45),
        });

        // Footer
        page.drawText(text, {
            x: 20,
            y: 15,
            size: 7,
            font,
            color: rgb(0.5, 0.5, 0.5),
            opacity: 0.6,
        });
    }

    return doc.save();
}
