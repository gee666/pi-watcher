// Scripted offline model provider for runtime integration tests.
import { fauxAssistantMessage, fauxProvider, fauxToolCall, type FauxResponseFactory } from "@earendil-works/pi-ai";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export default function (pi: ExtensionAPI) {
	let sideSessionFile = "<unset>";
	let sideSessionId = "<unset>";
	pi.on("session_start", (_event, ctx) => {
		sideSessionFile = ctx.sessionManager.getSessionFile() ?? "<unset>";
		sideSessionId = ctx.sessionManager.getSessionId();
	});
	const faux = fauxProvider({ provider: "faux", models: [{ id: "faux-1" }, { id: "faux-2" }] });
	const respond: FauxResponseFactory = ({ messages }) => {
		// Pi can append a system prompt patch after a tool result when the model changes.
		let i = messages.length - 1;
		while (i >= 0 && messages[i]?.role !== "user" && messages[i]?.role !== "toolResult") i--;
		const last = messages[i];
		const content = last && (last.role === "user" || last.role === "toolResult") ? last.content : "";
		const text = typeof content === "string" ? content : content.map(c => c.type === "text" ? c.text : "").join("");
		if (last?.role === "toolResult") {
			return fauxAssistantMessage(`TOOL ${last.toolName} ${last.isError ? "ERROR" : "OK"}: ${text}`);
		}
		const prompt = text;
		if (prompt.startsWith("LIVE")) return fauxAssistantMessage(fauxToolCall("live_main_tools", { limit: 3 }));
		if (prompt.startsWith("STEER")) {
			return fauxAssistantMessage(fauxToolCall("steer_main", { message: "please stop", mode: "steer", rationale: "asked" }));
		}
		if (prompt.startsWith("SYSPROMPT")) {
			const all = JSON.stringify(messages);
			const ok = all.includes("You are Watcher, the SIDE AGENT") &&
				all.includes(process.env.FIXTURE_MAIN_FILE ?? "<unset>") &&
				all.includes(sideSessionFile) && all.includes(sideSessionId) &&
				all.includes("PI_SESSION_FILE and PI_SESSION_ID") &&
				all.includes("YOUR Watcher session, NOT the MAIN agent") &&
				all.includes("The MAIN path above is authoritative");
			return fauxAssistantMessage(ok ? "SYSPROMPT_OK" : "SYSPROMPT_MISSING");
		}
		return fauxAssistantMessage(`echo: ${prompt}`);
	};
	faux.setResponses(Array.from({ length: 200 }, () => respond));
	pi.registerProvider(faux.provider);
}
