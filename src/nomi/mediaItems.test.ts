import { describe, expect, it } from "vitest";
import { mediaItemToMedia } from "./mediaItems";
import type { MediaItem } from "./types/api.nomis.id.mediaItems";

// Trimmed from live /media-items responses (2026-10-28).
const selfie: MediaItem = {
    uuid: "01a126f6-68ff-7400-8b3f-0dc2e706c863",
    created: "2026-10-10T17:57:25.370Z",
    type: "SelfieImage",
    selfieImageId: "a57516dc",
    selfieRequest: {
        id: 681780076,
        type: "Art",
        completed: "2026-10-10T17:57:25.370Z",
        artPrompt: "",
        nomiId: 118704157,
        nomiIds: [118704157],
        groupChatId: null,
    },
};

const edit: MediaItem = {
    uuid: "019f69fd-7f2e-7099-b456-ef70d803c48a",
    created: "2025-06-15T12:17:57.408Z",
    type: "EditedImage",
    imageEditRequest: {
        uuid: "6255edaa-0943-4b5d-ab9b-ebfaa8965c3c",
        completed: "2025-06-15T12:17:57.408Z",
        textPrompt: "",
        nomiIds: [1721827775],
    },
};

const video: MediaItem = {
    uuid: "01a13901-ae47-7c6e-98ed-b01bb2df191a",
    created: "2026-10-14T06:02:53.882Z",
    type: "Video",
    videoRequest: {
        uuid: "b1cc697a-56bd-4c77-a490-4bd25050ce35",
        completed: "2026-10-14T06:02:53.882Z",
        textPrompt: "",
        nomiIds: [1288227898],
    },
};

describe("mediaItemToMedia", () => {
    it("keeps a selfie's image id and request id for the old download URL", () => {
        const media = mediaItemToMedia(selfie);
        expect(media).toMatchObject({
            mediaType: "Selfie",
            id: "a57516dc",
            selfieRequestId: 681780076,
            type: "Art",
            completed: "2026-10-10T17:57:25.370Z",
            nomiId: 118704157,
        });
    });

    it("maps an edited image to its request uuid", () => {
        const media = mediaItemToMedia(edit);
        expect(media).toMatchObject({
            mediaType: "ImageEditRequest",
            uuid: "6255edaa-0943-4b5d-ab9b-ebfaa8965c3c",
        });
        expect(media?.id).toBeUndefined();
    });

    it("maps a video to its request uuid", () => {
        expect(mediaItemToMedia(video)).toMatchObject({
            mediaType: "VideoRequest",
            uuid: "b1cc697a-56bd-4c77-a490-4bd25050ce35",
        });
    });

    it("falls back to the item's created date when the request has none", () => {
        const media = mediaItemToMedia({
            ...video,
            videoRequest: { ...video.videoRequest!, completed: null },
        });
        expect(media?.completed).toBe("2026-10-14T06:02:53.882Z");
    });

    it("skips types the album never exported", () => {
        expect(
            mediaItemToMedia({
                uuid: "c",
                created: "2026-06-18T21:55:34.067Z",
                type: "CharacterImage",
            }),
        ).toBeNull();
    });
});
