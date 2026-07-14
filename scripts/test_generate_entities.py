#!/usr/bin/env python3
"""Unit tests for entity generator metadata."""

from __future__ import annotations

import ast
import unittest
from pathlib import Path

GENERATOR = Path(__file__).parent / "generate_entities.py"


class GenerateEntitiesTests(unittest.TestCase):
    """Guardrails for ENTITIES and COMPOSITE metadata in the generator."""

    @classmethod
    def setUpClass(cls) -> None:
        """Load ENTITIES and COMPOSITE tables from the generator module."""
        module = ast.parse(GENERATOR.read_text(encoding="utf-8"))
        for node in module.body:
            if isinstance(node, ast.Assign):
                for target in node.targets:
                    if isinstance(target, ast.Name) and target.id == "ENTITIES":
                        cls.entities = ast.literal_eval(node.value)
                    if isinstance(target, ast.Name) and target.id == "COMPOSITE":
                        cls.composite = ast.literal_eval(node.value)

    def test_entity_filters_use_string_foreign_keys(self) -> None:
        """Filter fields that reference ids must use String in Rust."""
        for entity in self.entities:
            for field_name, rust_type in entity.get("filters", []):
                if field_name.endswith("_id") or field_name == "taggable_id":
                    self.assertEqual(
                        rust_type,
                        "String",
                        f"{entity['name']} filter {field_name} should be String",
                    )

    def test_entity_foreign_key_field_types_are_string(self) -> None:
        """Entity *_id columns must map to String-compatible Rust types."""
        for entity in self.entities:
            for field_name, rust_type, *_rest in entity["fields"]:
                if field_name.endswith("_id") or field_name == "taggable_id":
                    self.assertIn(
                        "String",
                        rust_type,
                        f"{entity['name']}.{field_name} should reference String ids",
                    )

    def test_composite_keys_use_string_ids(self) -> None:
        """Composite entity keys must use String ids."""
        for entity in self.composite:
            for field_name, rust_type in entity["keys"]:
                self.assertEqual(rust_type, "String", f"{entity['name']} key {field_name}")


if __name__ == "__main__":
    unittest.main()
