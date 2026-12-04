from pathlib import Path
import sys
from PIL import Image, ImageDraw
from reportlab.graphics.barcode import qr as reportlab_qr

DEFAULT_URL = "https://globalsupportnetwork.org/pilot/?campaign=GSN-SM-20260921-001&platform=poster&region=wave-b&creative=community-value-record"
DEFAULT_OUT = Path(__file__).resolve().parent / "GSN-SM-20260921-001-community-value-record-qr.png"


def draw_qr_png(value: str, out: Path) -> None:
    widget = reportlab_qr.QrCodeWidget(value)
    matrix = widget.qr
    matrix.make()
    modules = matrix.getModuleCount()
    quiet_zone = 4
    box = 12
    size = (modules + quiet_zone * 2) * box
    image = Image.new("RGB", (size, size), "white")
    draw = ImageDraw.Draw(image)
    for row in range(modules):
        for col in range(modules):
            if matrix.isDark(row, col):
                x0 = (col + quiet_zone) * box
                y0 = (row + quiet_zone) * box
                draw.rectangle((x0, y0, x0 + box - 1, y0 + box - 1), fill="#061827")
    out.parent.mkdir(parents=True, exist_ok=True)
    image.save(out)


if __name__ == "__main__":
    url = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_URL
    out = Path(sys.argv[2]) if len(sys.argv) > 2 else DEFAULT_OUT
    draw_qr_png(url, out)
    print(out)
    print(url)