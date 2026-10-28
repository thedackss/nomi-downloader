// GET /nomis/{id}/media-items?page=N, which replaced /medias on 2026-10-28.
// Only the fields the album export reads are typed.

export interface ApiNomisIdMediaItemsResponse {
    maxPages: number;
    page: number;
    mediaItems: MediaItem[];
}

export interface MediaItem {
    uuid: string;
    created: string;
    /** "SelfieImage" | "EditedImage" | "Video" | "CharacterImage" | ... */
    type: string;
    selfieImageId?: string | null;
    selfieRequest?: {
        id: number;
        /** "Photo" | "Art" */
        type: string;
        completed: string | null;
        artPrompt?: string | null;
        nomiId?: number | null;
        nomiIds?: number[];
        groupChatId?: number | null;
    } | null;
    imageEditRequest?: {
        uuid: string;
        completed: string | null;
        textPrompt?: string | null;
        nomiIds?: number[];
    } | null;
    videoRequest?: {
        uuid: string;
        completed: string | null;
        textPrompt?: string | null;
        nomiIds?: number[];
    } | null;
}
