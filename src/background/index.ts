import { SESSION_EXPIRED_MESSAGE, isSessionExpired } from "../nomi/errors";
import type { DownloadStatus } from "../popup/components/Info/interfaces";
import { Log, setDebugLogging, setLogContext } from "../utils/log";
import { buildReportText } from "../utils/report";
import { Nomi } from "./nomi/index";

// On Firefox the background is a DOM page, so the log module's
// typeof-document heuristic would label these lines "popup" and clobber the
// popup's buffer; declare the context before anything logs.
setLogContext("background");

const nomi = new Nomi();

let downloadStatus: DownloadStatus = {
    inProgress: false,
    message: "You shouldn't be able to see this message",
    id: null,
    type: null,
};

function updateDownloadStatus(status: DownloadStatus) {
    downloadStatus = status;
    chrome.runtime
        .sendMessage({
            type: "DOWNLOAD_STATUS_UPDATE",
            status,
        })
        .catch(() => {});
}

/**
 * Forward a worker-side error to the popup so it can offer to send a report.
 * The text is built here so the worker's own recent logs are included.
 */
function reportError(message: string, error: unknown) {
    chrome.runtime
        .sendMessage({
            type: "ERROR_REPORT",
            report: { message, text: buildReportText(error, "background") },
        })
        .catch(() => {});
}

type ProgressFn = (message: string) => void;

/**
 * Shared lifecycle for every download: guards against concurrent downloads,
 * publishes start/done/error status, and exposes a progress callback to the work.
 */
async function runDownload(
    id: number,
    messages: { start: string; done: string; error: string },
    work: (onProgress: ProgressFn) => Promise<unknown>,
    type: "nomi" | "group" = "nomi",
) {
    if (downloadStatus.inProgress) {
        Log("Already downloading");
        return;
    }

    const setNomiStatus = (message: string) =>
        updateDownloadStatus({
            inProgress: true,
            message,
            id,
            type,
        });

    const setIdleStatus = (message: string) =>
        updateDownloadStatus({
            inProgress: false,
            message,
            id: null,
            type: null,
        });

    setNomiStatus(messages.start);

    // Chrome may kill an idle MV3 service worker after ~30s even with plain
    // fetches in flight, silently aborting long exports with no error shown.
    // Touching an extension API resets the idle timer, so tick one for the
    // whole download. (No-op on Firefox, where the background is a page.)
    const heartbeat = setInterval(() => {
        try {
            chrome.runtime.getPlatformInfo().catch(() => {});
        } catch {
            // API unavailable (tests); nothing to keep alive.
        }
    }, 20_000);

    try {
        // Work may return a closing message (e.g. a fallback notice) to show
        // instead of the generic "done" status.
        const result = await work(setNomiStatus);
        setIdleStatus(
            typeof result === "string" && result ? result : messages.done,
        );
    } catch (error) {
        Log(messages.error, error);
        // A dead nomi.ai session is the user's to fix, not a bug to report.
        if (isSessionExpired(error)) {
            setIdleStatus(SESSION_EXPIRED_MESSAGE);
            return;
        }
        setIdleStatus(messages.error);
        reportError(messages.error, error);
    } finally {
        clearInterval(heartbeat);
    }
}

/** Build and save a Nomi's mind map as HTML. Returns false if none exists. */
function downloadMindMap(
    nomiId: number,
    onProgress?: ProgressFn,
): Promise<boolean> {
    return nomi.downloadMindMap({ nomiId, onProgress });
}

function main() {
    Log("Extension initialized");

    chrome.runtime.onMessage.addListener((message, _, sendResponse) => {
        if (message.type === "GET_DOWNLOAD_STATUS") {
            sendResponse(downloadStatus);
            return;
        }

        const { nomiId } = message.data;
        setDebugLogging(message.data.debug ?? false);
        nomi.setEmbedHeaderVideo(message.data.embedHeaderVideo ?? false);

        switch (message.type) {
            case "DOWNLOAD_ALBUM": {
                const {
                    downloadQuantity,
                    folderization,
                    quality,
                    imagesPerZip,
                    maxZipSizeMB,
                    prompts,
                    recentLimit,
                    startIndex,
                    incremental,
                } = message.data;
                runDownload(
                    nomiId,
                    {
                        start: "Starting download...",
                        done: "Album downloaded!",
                        error: "Error downloading album",
                    },
                    (onProgress) =>
                        nomi.downloadAlbum({
                            nomiId,
                            downloadQuantity,
                            folderization,
                            quality,
                            imagesPerZip,
                            maxZipSizeMB,
                            prompts,
                            recentLimit,
                            startIndex,
                            incremental,
                            onProgress,
                        }),
                );
                break;
            }
            case "DOWNLOAD_CHAT": {
                const {
                    maxMessages,
                    rangeStart,
                    rangeEnd,
                    messagesPerFile,
                    maxFileSizeMB,
                    maxZipSizeMB,
                    includeSelfies,
                    includeVoiceAudio,
                    voiceAudioRecentLimit,
                    incremental,
                } = message.data;
                runDownload(
                    nomiId,
                    {
                        start: "Starting download...",
                        done: "Chat downloaded!",
                        error: "Error downloading chat",
                    },
                    (onProgress) =>
                        nomi.downloadChat({
                            nomiId,
                            includeSelfies: includeSelfies ?? true,
                            includeVoiceAudio: includeVoiceAudio ?? false,
                            voiceAudioRecentLimit,
                            maxMessages,
                            rangeStart,
                            rangeEnd,
                            messagesPerFile,
                            maxFileSizeMB,
                            maxZipSizeMB,
                            incremental,
                            onProgress,
                        }),
                );
                break;
            }
            case "DOWNLOAD_GROUP_CHAT": {
                const {
                    groupId,
                    name,
                    info,
                    maxMessages,
                    rangeStart,
                    rangeEnd,
                    messagesPerFile,
                    maxFileSizeMB,
                    includeSelfies,
                    incremental,
                } = message.data;
                runDownload(
                    groupId,
                    {
                        start: "Starting download...",
                        done: "Group chat downloaded!",
                        error: "Error downloading group chat",
                    },
                    (onProgress) =>
                        nomi.downloadGroupChat({
                            groupId,
                            name,
                            info,
                            includeSelfies: includeSelfies ?? true,
                            maxMessages,
                            rangeStart,
                            rangeEnd,
                            messagesPerFile,
                            maxFileSizeMB,
                            incremental,
                            onProgress,
                        }),
                    "group",
                );
                break;
            }
            case "DOWNLOAD_GROUP_JSON": {
                const { groupId, name, info, rawData } = message.data;
                runDownload(
                    groupId,
                    {
                        start: "Starting JSON download...",
                        done: "Group JSON downloaded!",
                        error: "Error downloading group JSON",
                    },
                    () =>
                        nomi.downloadGroupJson(
                            { groupId, name, info },
                            rawData,
                        ),
                    "group",
                );
                break;
            }
            case "DOWNLOAD_GROUP_MARKDOWN": {
                const { groupId, name, info, newestFirst } = message.data;
                runDownload(
                    groupId,
                    {
                        start: "Starting Markdown download...",
                        done: "Group Markdown downloaded!",
                        error: "Error downloading group Markdown",
                    },
                    () =>
                        nomi.downloadGroupMarkdown(
                            { groupId, name, info },
                            newestFirst,
                        ),
                    "group",
                );
                break;
            }
            case "DOWNLOAD_MIND": {
                runDownload(
                    nomiId,
                    {
                        start: "Starting mind download...",
                        done: "Mind downloaded!",
                        error: "Error downloading mind",
                    },
                    async (onProgress) => {
                        const ok = await downloadMindMap(nomiId, onProgress);
                        if (!ok) throw new Error("No mind map data found");
                    },
                );
                break;
            }
            case "DOWNLOAD_BACKSTORY": {
                runDownload(
                    nomiId,
                    {
                        start: "Preparing shared notes...",
                        done: "Shared notes downloaded!",
                        error: "Error downloading shared notes",
                    },
                    async () => {
                        const ok = await nomi.downloadSharedNotes({ nomiId });
                        if (!ok) throw new Error("No shared notes found");
                    },
                );
                break;
            }
            case "DOWNLOAD_JSON": {
                const rawData = message.data?.rawData === true;
                runDownload(
                    nomiId,
                    {
                        start: "Starting JSON download...",
                        done: "JSON downloaded!",
                        error: "Error downloading JSON",
                    },
                    (onProgress) =>
                        nomi.downloadJson({ nomiId, onProgress }, rawData),
                );
                break;
            }
            case "DOWNLOAD_MARKDOWN": {
                runDownload(
                    nomiId,
                    {
                        start: "Starting Markdown download...",
                        done: "Markdown downloaded!",
                        error: "Error downloading Markdown",
                    },
                    (onProgress) =>
                        nomi.downloadMarkdown({
                            nomiId,
                            newestFirst: message.data?.newestFirst,
                            onProgress,
                        }),
                );
                break;
            }
            case "DOWNLOAD_CHAT_MARKDOWN": {
                const {
                    maxMessages,
                    rangeStart,
                    rangeEnd,
                    incremental,
                    newestFirst,
                } = message.data;
                runDownload(
                    nomiId,
                    {
                        start: "Starting chat Markdown download...",
                        done: "Chat Markdown downloaded!",
                        error: "Error downloading chat Markdown",
                    },
                    (onProgress) =>
                        nomi.downloadChatMarkdown({
                            nomiId,
                            maxMessages,
                            rangeStart,
                            rangeEnd,
                            incremental,
                            newestFirst,
                            onProgress,
                        }),
                );
                break;
            }
            case "DOWNLOAD_SIMPLE": {
                const {
                    downloadQuantity,
                    folderization,
                    quality,
                    maxZipSizeMB,
                    prompts,
                    maxMessages,
                    messagesPerFile,
                    maxFileSizeMB,
                    includeSelfies,
                    includeVoiceAudio,
                    voiceAudioRecentLimit,
                } = message.data;
                runDownload(
                    nomiId,
                    {
                        start: "Starting bundle download...",
                        done: "Bundle downloaded!",
                        error: "Error during download",
                    },
                    (onProgress) =>
                        nomi.downloadBundle({
                            nomiId,
                            downloadQuantity,
                            folderization,
                            quality,
                            maxZipSizeMB,
                            prompts,
                            maxMessages,
                            messagesPerFile,
                            maxFileSizeMB,
                            includeSelfies: includeSelfies ?? true,
                            includeVoiceAudio: includeVoiceAudio ?? false,
                            voiceAudioRecentLimit,
                            onProgress,
                        }),
                );
                break;
            }
            case "DOWNLOAD_ALL": {
                const {
                    downloadQuantity,
                    folderization,
                    quality,
                    imagesPerZip,
                    maxZipSizeMB,
                    prompts,
                    maxMessages,
                    messagesPerFile,
                    maxFileSizeMB,
                    includeSelfies,
                    rawData: allRawData,
                } = message.data;
                runDownload(
                    nomiId,
                    {
                        start: "Starting download...",
                        done: "All downloads complete!",
                        error: "Error during download",
                    },
                    async (onProgress) => {
                        // Best-effort: each step reports its own progress; album
                        // and chat swallow their own errors, mind/json are wrapped.
                        onProgress("Downloading album...");
                        await nomi.downloadAlbum({
                            nomiId,
                            downloadQuantity,
                            folderization,
                            quality,
                            imagesPerZip,
                            maxZipSizeMB,
                            prompts,
                            onProgress,
                        });

                        onProgress("Downloading chat...");
                        await nomi.downloadChat({
                            nomiId,
                            includeSelfies: includeSelfies ?? true,
                            maxMessages,
                            messagesPerFile,
                            maxFileSizeMB,
                            onProgress,
                        });

                        try {
                            onProgress("Downloading shared notes...");
                            await nomi.downloadSharedNotes({ nomiId });
                        } catch (err) {
                            Log("Shared notes step failed", err);
                        }

                        try {
                            onProgress("Downloading mind map...");
                            await downloadMindMap(nomiId, onProgress);
                        } catch (err) {
                            Log("Mind map step failed", err);
                        }

                        try {
                            onProgress("Downloading JSON...");
                            await nomi.downloadJson(
                                { nomiId, onProgress },
                                allRawData === true,
                            );
                        } catch (err) {
                            Log("JSON step failed", err);
                        }
                    },
                );
                break;
            }
        }
    });
}
main();
