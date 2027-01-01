import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent / "three-outcomes"
evidence = json.loads((ROOT / "moving-evidence.json").read_text(encoding="utf-8"))
font = ImageFont.truetype(r"C:\Windows\Fonts\segoeui.ttf", 16)
for scenario in ("blocked", "partial", "complete"):
    folder = ROOT / scenario
    frames = evidence[scenario]["frames"]
    source_folder = folder / "preview-frames"
    if scenario == "partial":
        frames = list(range(655, 712, 3))
        source_folder = folder / "focused-frames"
    ledger = json.loads((folder / "charge-ledger.json").read_text(encoding="utf-8"))["records"]
    images = []
    for frame in frames:
        row = ledger[(frame-1)*6 + 3]
        with Image.open(source_folder / f"{frame:03d}.png") as source:
            image = Image.new("RGB", (480, 540), (19, 21, 28))
            image.paste(source.convert("RGB"), (0, 0))
        draw = ImageDraw.Draw(image)
        draw.text((10, 485), f"FRAME {frame:03d}  |  VERTEX 3  |  CHARGE {row['charge_after']:.3f}", font=font, fill=(230, 230, 240))
        draw.text((10, 510), f"{row['visual_phase'].upper()}  |  DEVELOPMENT {row['development']:.3f}  |  RELEASE {row['released']:.3f}", font=font, fill=(185, 207, 222))
        images.append(image)
    output = folder / "motion.gif"
    poster = folder / "poster.png"
    if output.exists() or poster.exists():
        raise RuntimeError("Refusing to overwrite a moving preview.")
    durations = [180] * len(images)
    durations[-1] = 900
    images[0].save(output, save_all=True, append_images=images[1:], duration=durations, loop=0, optimize=False, disposal=2)
    images[0].save(poster)
    with Image.open(output) as saved:
        assert saved.n_frames == len(images)
    print("VERIFIED_MOVING_PREVIEW", scenario, len(images))
