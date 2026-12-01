import json
import os
import tempfile
import unittest
from pathlib import Path

from tools.build_page_render_jobs import build_page_render_jobs
from tools.threshold_paths import load_threshold_paths


class ThresholdPathTests(unittest.TestCase):
    def test_loads_final_canonical_layout(self) -> None:
        portable_ci = os.name != "nt"
        paths = load_threshold_paths(
            portable_paths=portable_ci,
            require_sources=not portable_ci,
        )

        if portable_ci:
            repository_root = Path(__file__).resolve().parent.parent
            self.assertEqual(
                paths.vault_root,
                Path(r"C:\Users\James Romeo\Threshold\Threshold-Studio-Content\publish"),
            )
            self.assertEqual(paths.glyph_root, repository_root / "vault" / "glyphs")
            self.assertEqual(paths.system_root, repository_root)
            self.assertEqual(paths.website_root, repository_root / "website")
            self.assertEqual(paths.html_inventory_root, repository_root / "html-inventory")
            self.assertEqual(paths.page_mapping_path, repository_root / "website" / "page-mapping.json")
            self.assertEqual(paths.page_templates_root, repository_root / "website" / "page-templates")
            self.assertEqual(paths.generated_pages_root, repository_root / "website" / "generated-pages")
            self.assertEqual(paths.render_jobs_path, repository_root / "website" / "data" / "vault-render-jobs.json")
            self.assertEqual(paths.world_root, repository_root / "world")
            self.assertEqual(paths.threshold_root, repository_root / "threshold")
            self.assertEqual(paths.node_bundles_root, repository_root / "node-bundles")
            return

        self.assertEqual(
            paths.vault_root,
            Path(r"C:\Users\James Romeo\Threshold\Threshold-Studio-Content\publish"),
        )
        self.assertEqual(paths.glyph_root, Path(r"C:\Threshold\vault\glyphs"))
        self.assertEqual(paths.system_root, Path(r"C:\Threshold"))
        self.assertEqual(paths.website_root, Path(r"C:\Threshold\website"))
        self.assertEqual(paths.html_inventory_root, Path(r"C:\Threshold\html-inventory"))
        self.assertEqual(paths.page_mapping_path, Path(r"C:\Threshold\website\page-mapping.json"))
        self.assertEqual(paths.page_templates_root, Path(r"C:\Threshold\website\page-templates"))
        self.assertEqual(paths.generated_pages_root, Path(r"C:\Threshold\website\generated-pages"))
        self.assertEqual(paths.render_jobs_path, Path(r"C:\Threshold\website\data\vault-render-jobs.json"))
        self.assertEqual(paths.world_root, Path(r"C:\Threshold\world"))
        self.assertEqual(paths.threshold_root, Path(r"C:\Threshold\threshold"))
        self.assertEqual(paths.node_bundles_root, Path(r"C:\Threshold\node-bundles"))

    def test_rebases_repository_paths_for_portable_ci(self) -> None:
        with tempfile.TemporaryDirectory() as temporary_directory:
            repository_root = Path(temporary_directory).resolve()
            config_path = repository_root / "threshold.config.json"
            config_path.write_text(
                json.dumps(
                    {
                        "vaultRoot": r"C:\External\vault",
                        "glyphRoot": r"C:\Threshold\vault\glyphs",
                        "systemRoot": r"C:\Threshold",
                        "websiteRoot": r"C:\Threshold\website",
                        "htmlInventoryRoot": r"C:\Threshold\html-inventory",
                        "worldRoot": r"C:\Threshold\world",
                        "thresholdRoot": r"C:\Threshold\threshold",
                        "nodeBundlesRoot": r"C:\Threshold\node-bundles",
                        "scriptsRoot": r"C:\Threshold\scripts",
                        "toolsRoot": r"C:\Threshold\tools",
                        "pages": {
                            "mapping": "page-mapping.json",
                            "templates": "page-templates",
                            "output": "generated-pages",
                            "renderJobs": "data/vault-render-jobs.json",
                        },
                    }
                ),
                encoding="utf-8",
            )

            paths = load_threshold_paths(
                config_path,
                portable_paths=True,
                require_sources=False,
            )

            self.assertEqual(paths.system_root, repository_root)
            self.assertEqual(paths.website_root, repository_root / "website")
            self.assertEqual(paths.vault_root, Path(r"C:\External\vault"))
            self.assertEqual(
                paths.render_jobs_path,
                repository_root / "website" / "data" / "vault-render-jobs.json",
            )
            paths.render_jobs_path.parent.mkdir(parents=True)
            (paths.website_root / "data" / "threshold-vault.json").write_text(
                json.dumps({"documents": []}), encoding="utf-8"
            )
            paths.page_mapping_path.write_text(
                json.dumps({"version": 1, "pages": []}), encoding="utf-8"
            )
            self.assertEqual(build_page_render_jobs(paths), {"version": 1, "jobs": []})
            self.assertEqual(
                json.loads(paths.render_jobs_path.read_text(encoding="utf-8")),
                {"version": 1, "jobs": []},
            )
            configured_paths = load_threshold_paths(
                config_path,
                portable_paths=False,
                require_sources=False,
            )
            self.assertEqual(configured_paths.website_root, Path(r"C:\Threshold\website"))


if __name__ == "__main__":
    unittest.main()