"""
AuraOS — Extensible Plugin Engine (AgentSkills)
===============================================

Drop a `.py` file into `plugins/`, restart (or hot-reload), and its functions
become first-class agent tools. No registration boilerplate.

How a plugin is recognised
---------------------------
A plugin function is any module-level callable decorated with `@agent_skill`
(preferred) OR any public function whose name starts with `skill_`. This dual
convention keeps third-party contributions trivial while staying explicit.

    # plugins/notion.py
    from auraos.plugins.loader import agent_skill

    @agent_skill(name="notion_create_page", description="Create a Notion page")
    async def create_page(title: str, body: str, database_id: str) -> str:
        ...

The loader introspects each function with `inspect.signature` + type hints and
emits an **OpenAI-compatible JSON tool schema** (the same shape LangChain and
the Chat Completions API expect). Both sync and async callables are supported;
sync ones are executed in a thread so they never block the event loop.

Safety
------
* Import failures in one plugin never abort loading of the others.
* Each plugin is imported in isolation with a clear error surfaced to logs.
* `reload()` allows hot-swapping skills without restarting the OS.
"""

from __future__ import annotations

import asyncio
import importlib.util
import inspect
import logging
import types
import typing
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Awaitable, Callable, Optional, get_args, get_origin

logger = logging.getLogger("auraos.plugins")

# Marker attribute stamped by the decorator.
_SKILL_ATTR = "__aura_skill__"
_NAME_PREFIX = "skill_"


# --- Decorator -------------------------------------------------------------


def agent_skill(
    _fn: Optional[Callable] = None,
    *,
    name: Optional[str] = None,
    description: Optional[str] = None,
):
    """Mark a function as an agent skill and attach metadata.

    Usable bare (`@agent_skill`) or parameterised
    (`@agent_skill(name=..., description=...)`).
    """

    def wrap(fn: Callable) -> Callable:
        setattr(
            fn,
            _SKILL_ATTR,
            {
                "name": name or fn.__name__,
                "description": description or (inspect.getdoc(fn) or "").strip(),
            },
        )
        return fn

    return wrap(_fn) if callable(_fn) else wrap


# --- JSON schema mapping ---------------------------------------------------

_PRIMITIVE_MAP: dict[Any, str] = {
    str: "string",
    int: "integer",
    float: "number",
    bool: "boolean",
    dict: "object",
    list: "array",
}


def _py_type_to_json(annotation: Any) -> dict[str, Any]:
    """Best-effort mapping of a Python annotation to a JSON-schema fragment."""
    if annotation is inspect.Parameter.empty or annotation is Any:
        return {"type": "string"}

    origin = get_origin(annotation)

    # Optional[X] / Union[..., None] -> unwrap to the first non-None arg.
    if origin is typing.Union:
        args = [a for a in get_args(annotation) if a is not type(None)]
        if len(args) == 1:
            return _py_type_to_json(args[0])
        return {"anyOf": [_py_type_to_json(a) for a in args]}

    if origin in (list, typing.List):
        (item_type,) = get_args(annotation) or (str,)
        return {"type": "array", "items": _py_type_to_json(item_type)}

    if origin in (dict, typing.Dict):
        return {"type": "object"}

    return {"type": _PRIMITIVE_MAP.get(annotation, "string")}


@dataclass
class LoadedSkill:
    """A discovered plugin function plus its generated tool schema."""

    name: str
    description: str
    func: Callable[..., Any]
    is_async: bool
    schema: dict[str, Any]
    source_file: str

    async def invoke(self, **kwargs: Any) -> Any:
        """Call the skill, offloading sync callables to a worker thread."""
        if self.is_async:
            return await self.func(**kwargs)
        return await asyncio.to_thread(self.func, **kwargs)


class PluginLoader:
    """Discovers, introspects and exposes plugins as agent tools."""

    def __init__(self, plugins_dir: str | Path = "plugins") -> None:
        self._dir = Path(plugins_dir)
        self._skills: dict[str, LoadedSkill] = {}

    # -- discovery ----------------------------------------------------------

    def load(self) -> dict[str, LoadedSkill]:
        """Scan the plugins directory and (re)build the skill registry."""
        self._skills.clear()
        if not self._dir.exists():
            logger.info("Plugins dir %s not found; no skills loaded.", self._dir)
            return {}

        for path in sorted(self._dir.glob("*.py")):
            if path.name.startswith("_"):
                continue
            try:
                module = self._import_isolated(path)
            except Exception as exc:  # noqa: BLE001 — isolate broken plugins
                logger.error("Failed to import plugin %s: %s", path.name, exc)
                continue
            self._harvest(module, path)

        logger.info("Loaded %d agent skill(s): %s", len(self._skills), list(self._skills))
        return dict(self._skills)

    def reload(self) -> dict[str, LoadedSkill]:
        """Alias for hot-reloading; re-imports every plugin fresh."""
        return self.load()

    def _import_isolated(self, path: Path) -> types.ModuleType:
        """Import a file as a uniquely-named module without polluting sys.path."""
        mod_name = f"auraos_plugin_{path.stem}"
        spec = importlib.util.spec_from_file_location(mod_name, path)
        if spec is None or spec.loader is None:
            raise ImportError(f"cannot build import spec for {path}")
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)  # may raise; caller isolates
        return module

    def _harvest(self, module: types.ModuleType, path: Path) -> None:
        """Extract qualifying callables from a module into the registry."""
        for attr_name, obj in inspect.getmembers(module, callable):
            meta = getattr(obj, _SKILL_ATTR, None)
            qualifies = meta is not None or (
                attr_name.startswith(_NAME_PREFIX) and not attr_name.startswith("_")
            )
            # Only accept functions actually defined in this plugin module.
            if not qualifies or getattr(obj, "__module__", None) != module.__name__:
                continue

            skill = self._build_skill(obj, meta, path)
            if skill.name in self._skills:
                logger.warning(
                    "Duplicate skill '%s' in %s overrides earlier definition.",
                    skill.name, path.name,
                )
            self._skills[skill.name] = skill

    def _build_skill(
        self, func: Callable, meta: Optional[dict], path: Path
    ) -> LoadedSkill:
        name = (meta or {}).get("name") or func.__name__
        description = (meta or {}).get("description") or (inspect.getdoc(func) or "").strip()
        schema = self._function_to_schema(func, name, description)
        return LoadedSkill(
            name=name,
            description=description,
            func=func,
            is_async=inspect.iscoroutinefunction(func),
            schema=schema,
            source_file=str(path),
        )

    # -- schema generation --------------------------------------------------

    def _function_to_schema(
        self, func: Callable, name: str, description: str
    ) -> dict[str, Any]:
        """Convert a callable signature into an OpenAI tool schema."""
        sig = inspect.signature(func)
        try:
            hints = typing.get_type_hints(func)
        except Exception:  # noqa: BLE001 — tolerate unresolved forward refs
            hints = {}

        properties: dict[str, Any] = {}
        required: list[str] = []

        for pname, param in sig.parameters.items():
            if pname in ("self", "cls") or param.kind in (
                inspect.Parameter.VAR_POSITIONAL,
                inspect.Parameter.VAR_KEYWORD,
            ):
                continue
            annotation = hints.get(pname, param.annotation)
            prop = _py_type_to_json(annotation)
            if param.default is inspect.Parameter.empty:
                required.append(pname)
            else:
                prop["default"] = _json_safe(param.default)
            properties[pname] = prop

        return {
            "type": "function",
            "function": {
                "name": name,
                "description": description or f"Auto-loaded skill '{name}'.",
                "parameters": {
                    "type": "object",
                    "properties": properties,
                    "required": required,
                },
            },
        }

    # -- accessors ----------------------------------------------------------

    @property
    def skills(self) -> dict[str, LoadedSkill]:
        return dict(self._skills)

    def openai_tool_schemas(self) -> list[dict[str, Any]]:
        """All skills as OpenAI-compatible tool schemas (append to tool list)."""
        return [s.schema for s in self._skills.values()]

    def as_langchain_tools(self) -> list[Any]:
        """Wrap skills as LangChain StructuredTools for LangGraph nodes."""
        from langchain_core.tools import StructuredTool

        tools: list[Any] = []
        for skill in self._skills.values():
            tools.append(
                StructuredTool.from_function(
                    coroutine=_make_coroutine(skill),
                    name=skill.name,
                    description=skill.description or f"Skill '{skill.name}'.",
                )
            )
        return tools

    def get(self, name: str) -> Optional[LoadedSkill]:
        return self._skills.get(name)


def _make_coroutine(skill: LoadedSkill) -> Callable[..., Awaitable[Any]]:
    """Bind a skill into an async callable for LangChain."""

    async def _call(**kwargs: Any) -> Any:
        try:
            return await skill.invoke(**kwargs)
        except Exception as exc:  # noqa: BLE001 — tools return errors as strings
            return f"ERROR in skill '{skill.name}': {exc}"

    _call.__name__ = skill.name
    return _call


def _json_safe(value: Any) -> Any:
    """Coerce default values to JSON-serialisable primitives."""
    if isinstance(value, (str, int, float, bool)) or value is None:
        return value
    return str(value)


__all__ = ["PluginLoader", "LoadedSkill", "agent_skill"]
