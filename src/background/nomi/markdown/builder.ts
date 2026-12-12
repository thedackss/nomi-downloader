// Renders the same data as the JSON export (minus raw) into a human-readable
// Markdown document, following the layout in ~/dev/nomi/files references:
// "# Nomi Information", "# Shared Notes" with "## Section" headers, and a
// "# Chat Log" of <pre> blocks, oldest first by default, with voice calls and
// their transcripts placed in the log at the time they started. Image Settings
// and Mind Map sections are added in the same style.
//
// Pure data transform, React-free so it can run in the service worker.

import type { Message } from "../../../nomi/types/api.nomis.id.chat";
import type { VoiceCallWithMessages } from "../../../nomi/types/api.nomis.id.voiceCalls";
import type { NomiJsonInput } from "../json/builder";
import { buildMindMapPayload } from "../mindmap/builder";
import {
    buildAnchorRefs,
    buildImageNotes,
    buildSharedNotes,
} from "../sharednotes/builder";

/** Wrap chat text in a whitespace-preserving <pre>, escaping HTML. */
function pre(text: string | null | undefined): string {
    // The API returns null text for some messages (voice messages,
    // selfie-only turns), even though the type says string.
    const escaped = (text ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
    return `<pre style="white-space: pre-wrap; word-wrap: break-word;">${escaped}</pre>`;
}

export interface MarkdownOptions {
    /** List the chat log newest to oldest instead of oldest to newest. */
    newestFirst?: boolean;
}

/** One voice call: a header with date and duration, then its transcript. */
function voiceCallLines(name: string, call: VoiceCallWithMessages): string[] {
    const started = new Date(call.started);
    let header = `### Voice call, ${started.toDateString()}`;
    if (call.ended) {
        const secs = Math.max(
            0,
            Math.round(
                (new Date(call.ended).getTime() - started.getTime()) / 1000,
            ),
        );
        const mins = Math.floor(secs / 60);
        header += ` (${mins}:${String(secs % 60).padStart(2, "0")})`;
    }
    const out = [header];
    if (call.messages.length === 0) out.push("_No transcript available._");
    for (const line of call.messages) {
        out.push(`**${line.type === "User" ? "User" : name}** (call)`);
        out.push(pre(line.text));
    }
    out.push("");
    return out;
}

/** "# Shared Notes" block (the Nomi's backstory), or [] when there are none. */
function sharedNotesSection(
    name: string,
    shared: NomiJsonInput["shared"],
): string[] {
    const notes = shared ? buildSharedNotes(name, shared) : [];
    if (notes.length === 0) return [];
    const out: string[] = ["# Shared Notes"];
    for (const note of notes) {
        out.push(`## ${note.title}`);
        out.push(note.content);
        out.push("");
    }
    return out;
}

/**
 * "# Chat Log" block, or [] when there is nothing to list. Voice calls join
 * the messages by start time, the same timeline the HTML export shows.
 */
function chatLogSection(
    name: string,
    messages: NomiJsonInput["messages"],
    voiceCalls: VoiceCallWithMessages[],
    { newestFirst = false }: MarkdownOptions,
): string[] {
    type Entry =
        | { at: number; message: Message }
        | { at: number; call: VoiceCallWithMessages };
    const entries: Entry[] = [];
    for (const m of messages) {
        if ("sent" in m) entries.push({ at: Date.parse(m.sent), message: m });
    }
    for (const call of voiceCalls) {
        entries.push({ at: Date.parse(call.started), call });
    }
    if (entries.length === 0) return [];
    // Stable sort: messages already arrive oldest -> newest.
    entries.sort((a, b) => a.at - b.at);
    if (newestFirst) entries.reverse();

    const out: string[] = ["# Chat Log"];
    out.push(
        newestFirst
            ? "> Messages are ordered from newest to oldest."
            : "> Messages are ordered from oldest to newest.",
    );
    out.push("");
    for (const entry of entries) {
        if ("call" in entry) {
            for (const line of voiceCallLines(name, entry.call)) out.push(line);
            continue;
        }
        const { message } = entry;
        const sender =
            message.type === "Nomi" || message.type === "NomiStarter"
                ? name
                : "User";
        out.push(
            `**${sender}**${message.isVoiceMessage ? " 🎙 (voice message)" : ""}`,
        );
        out.push(pre(message.text));
        out.push("");
    }
    return out;
}

/**
 * A focused Markdown export with only the backstory (Shared Notes) and the
 * chat log, voice calls included; no Nomi info, image settings or mind map.
 */
export function buildChatMarkdown(
    input: NomiJsonInput,
    options: MarkdownOptions = {},
): string {
    const { nomi, shared, messages, voiceCalls } = input;
    const out = sharedNotesSection(nomi.name, shared);
    // Not push(...lines): a long chat overflows the argument limit.
    for (const line of chatLogSection(nomi.name, messages, voiceCalls, options))
        out.push(line);
    return out.join("\n");
}

export function buildNomiMarkdown(
    input: NomiJsonInput,
    options: MarkdownOptions = {},
): string {
    const { nomiId, nomi, shared, anchors, mind, messages, voiceCalls } = input;
    const name = nomi.name;
    const out: string[] = [];

    out.push("# Nomi Information");
    out.push(`- **ID**: ${nomi.id}`);
    out.push(`- **Name**: ${name}`);
    out.push(`- **Created**: ${nomi.created}`);
    out.push(`- **Gender**: ${nomi.gender}`);
    out.push("");

    out.push(...sharedNotesSection(name, shared));

    const anchorRefs = anchors ? buildAnchorRefs(nomiId, anchors) : [];
    const imageNotes = shared ? buildImageNotes(name, shared) : [];
    if (anchorRefs.length > 0 || imageNotes.length > 0) {
        out.push("# Image Settings");
        if (anchorRefs.length > 0) {
            out.push(`## ${name}'s Anchors`);
            anchorRefs.forEach((anchor, i) => {
                out.push(`### Anchor ${i + 1}`);
                if (anchor.anchorType)
                    out.push(`- **Anchor Type**: ${anchor.anchorType}`);
                if (anchor.style) out.push(`- **Style**: ${anchor.style}`);
                out.push(
                    `- **Fidelity**: ${Math.round(anchor.fidelity * 100)}%`,
                );
                if (anchor.appearanceTraits)
                    out.push(
                        `- **Appearance Traits**: ${anchor.appearanceTraits}`,
                    );
                if (anchor.additionalTraits)
                    out.push(
                        `- **Additional Appearance Traits**: ${anchor.additionalTraits}`,
                    );
                if (anchor.stickyAesthetic)
                    out.push(
                        `- **Sticky Aesthetic**: ${anchor.stickyAesthetic}`,
                    );
                out.push("");
            });
        }
        for (const note of imageNotes) {
            out.push(`## ${note.title}`);
            out.push(note.content);
            out.push("");
        }
    }

    if (mind) {
        const { entries } = buildMindMapPayload(
            name,
            mind,
            new Date().toISOString(),
        );
        if (entries.length > 0) {
            out.push("# Mind Map");
            for (const entry of entries) {
                out.push(`## ${entry.title}`);
                out.push(`- ${entry.category} · ${entry.memoryCount} memories`);
                if (entry.dossier) out.push(entry.dossier);
                if (entry.relations.length > 0) {
                    const rels = entry.relations
                        .map((r) => `${r.title} (${r.sharedMemories})`)
                        .join(", ");
                    out.push(`**Related to:** ${rels}`);
                }
                out.push("");
            }
        }
    }

    // Not push(...lines): a long chat has more lines than a call can take
    // as arguments, which overflows the stack.
    for (const line of chatLogSection(name, messages, voiceCalls, options))
        out.push(line);

    return out.join("\n");
}
