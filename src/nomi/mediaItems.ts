import type { MediaItem } from "./types/api.nomis.id.mediaItems";
import type { Media } from "./types/api.nomis.id.medias";

/**
 * Map a `/media-items` entry onto the `/medias` shape the album export was
 * built on. The per-request download URLs still work, so selfies keep their
 * image id (the id the chat feed links to) and edits and videos their request
 * uuid. Types the old listing never had (character images, uploads) return
 * null and are skipped, as before.
 */
export function mediaItemToMedia(item: MediaItem): Media | null {
    const empty = { hidden: false, reaction: null, groupChatId: null };

    if (
        item.type === "SelfieImage" &&
        item.selfieRequest &&
        item.selfieImageId
    ) {
        const request = item.selfieRequest;
        return {
            ...empty,
            mediaType: "Selfie",
            id: item.selfieImageId,
            selfieRequestId: request.id,
            type: request.type,
            artPrompt: request.artPrompt,
            completed: request.completed ?? item.created,
            nomiId: request.nomiId ?? null,
            nomiIds: request.nomiIds,
            groupChatId: request.groupChatId ?? null,
        } as unknown as Media;
    }
    if (item.type === "EditedImage" && item.imageEditRequest) {
        const request = item.imageEditRequest;
        return {
            ...empty,
            mediaType: "ImageEditRequest",
            id: undefined,
            uuid: request.uuid,
            textPrompt: request.textPrompt ?? undefined,
            completed: request.completed ?? item.created,
            nomiId: null,
            nomiIds: request.nomiIds,
        } as unknown as Media;
    }
    if (item.type === "Video" && item.videoRequest) {
        const request = item.videoRequest;
        return {
            ...empty,
            mediaType: "VideoRequest",
            id: undefined,
            uuid: request.uuid,
            textPrompt: request.textPrompt ?? undefined,
            completed: request.completed ?? item.created,
            nomiId: null,
            nomiIds: request.nomiIds,
        } as unknown as Media;
    }
    return null;
}
