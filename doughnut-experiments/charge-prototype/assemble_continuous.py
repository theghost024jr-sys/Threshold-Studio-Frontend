import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent / "continuous"
frames = json.loads((ROOT / "preview-frames.json").read_text())
records = json.loads((ROOT / "charge-ledger.json").read_text())["records"]
font = ImageFont.truetype(r"C:\Windows\Fonts\segoeui.ttf", 16)
images = []
for frame in frames:
    row = records[(frame-1)*6+3]
    with Image.open(ROOT / "preview-frames" / f"{frame:04d}.png") as source:
        image = Image.new("RGB", (480, 540), (19, 21, 28))
        image.paste(source.convert("RGB"), (0, 0))
    draw = ImageDraw.Draw(image)
    draw.text((10, 485), f"FRAME {frame:04d}  |  CYCLE {(frame-1)//720+1}  |  VERTEX 3", font=font, fill=(230, 230, 240))
    draw.text((10, 510), f"{row['visual_phase'].upper()}  |  CHARGE {row['charge_after']:.3f}  |  RELEASE {row['released']:.3f}", font=font, fill=(185, 207, 222))
    images.append(image)
output = ROOT / "continuity.gif"
poster = ROOT / "poster.png"
if output.exists() or poster.exists():
    raise RuntimeError("Refusing to overwrite continuity previews.")
durations = [220] * len(images)
durations[-1] = 900
images[0].save(output, save_all=True, append_images=images[1:], duration=durations, optimize=False, disposal=2)
images[0].save(poster)
with Image.open(output) as saved:
    assert saved.n_frames == len(images)
    assert "loop" not in saved.info
print("VERIFIED_ONE_SHOT_PREVIEW", len(images), output)
