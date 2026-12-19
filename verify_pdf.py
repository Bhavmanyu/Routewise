import pypdfium2 as pdfium
import os

pdf_path = "Problem_Understanding_and_Solution_RouteWise.pdf"
if os.path.exists(pdf_path):
    pdf = pdfium.PdfDocument(pdf_path)
    print(f"Total pages: {len(pdf)}")
    for i, page in enumerate(pdf):
        image = page.render(scale=2).to_pil()
        out_name = f"pdf_page_{i+1}.png"
        image.save(out_name)
        print(f"Saved {out_name} ({image.size[0]}x{image.size[1]})")
else:
    print("PDF not found")
