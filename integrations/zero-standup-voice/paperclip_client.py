"""Small async client for the zero.company-ops plugin routes.

The voice worker authenticates as the Chief of Staff agent with a Paperclip
agent API key, so every call is company-scoped and audited like any agent.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from typing import Any

import aiohttp


@dataclass
class PaperclipConfig:
    base_url: str
    api_key: str
    company_id: str
    plugin_id: str = "zero.company-ops"

    @classmethod
    def from_env(cls) -> "PaperclipConfig":
        missing = [k for k in ("PAPERCLIP_URL", "PAPERCLIP_AGENT_API_KEY", "PAPERCLIP_COMPANY_ID") if not os.getenv(k)]
        if missing:
            raise RuntimeError(f"Missing environment variables: {', '.join(missing)}")
        return cls(
            base_url=os.environ["PAPERCLIP_URL"].rstrip("/"),
            api_key=os.environ["PAPERCLIP_AGENT_API_KEY"],
            company_id=os.environ["PAPERCLIP_COMPANY_ID"],
            plugin_id=os.getenv("PAPERCLIP_PLUGIN_ID", "zero.company-ops"),
        )


class PaperclipError(RuntimeError):
    def __init__(self, status: int, body: Any):
        super().__init__(f"Paperclip returned {status}: {body}")
        self.status = status
        self.body = body


class PaperclipClient:
    def __init__(self, config: PaperclipConfig, session: aiohttp.ClientSession | None = None):
        self.config = config
        self._session = session

    async def __aenter__(self) -> "PaperclipClient":
        if self._session is None:
            self._session = aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=20))
        return self

    async def __aexit__(self, *exc: object) -> None:
        await self.close()

    async def close(self) -> None:
        if self._session is not None:
            await self._session.close()
            self._session = None

    def _url(self, path: str) -> str:
        return f"{self.config.base_url}/api/plugins/{self.config.plugin_id}/api{path}"

    async def _request(self, method: str, path: str, *, params: dict[str, str] | None = None, json: Any = None) -> Any:
        if self._session is None:
            raise RuntimeError("PaperclipClient is not open")
        query = {"companyId": self.config.company_id, **(params or {})}
        headers = {"Authorization": f"Bearer {self.config.api_key}"}
        async with self._session.request(method, self._url(path), params=query, json=json, headers=headers) as resp:
            try:
                body = await resp.json(content_type=None)
            except Exception:  # noqa: BLE001 - surface any non-JSON body as text
                body = await resp.text()
            if resp.status >= 400:
                raise PaperclipError(resp.status, body)
            return body

    async def current_standup(self) -> dict[str, Any] | None:
        try:
            return await self._request("GET", "/standups/current")
        except PaperclipError as error:
            if error.status == 404:
                return None
            raise

    async def create_request(self, title: str, *, assignee_agent_id: str | None, description: str = "", urgent: bool = False, requested_by: str = "CEO") -> dict[str, Any]:
        return await self._request("POST", "/requests", json={
            "title": title,
            "description": description,
            "assigneeAgentId": assignee_agent_id,
            "urgent": urgent,
            "requestedBy": requested_by,
        })

    async def request_status(self, issue_ids: list[str]) -> list[dict[str, Any]]:
        if not issue_ids:
            return []
        body = await self._request("GET", "/requests/status", params={"ids": ",".join(issue_ids)})
        return list(body.get("results", []))

    async def submit_minutes(self, standup_id: str, summary: str, decisions: list[dict[str, Any]]) -> dict[str, Any]:
        return await self._request("POST", f"/standups/{standup_id}/minutes", json={"summary": summary, "decisions": decisions})
