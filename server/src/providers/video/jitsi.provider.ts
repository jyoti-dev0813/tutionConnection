import { randomBytes } from "node:crypto";
import { env } from "../../config/env.js";
import { AppError } from "../../utils/http.js";
import type { VideoProvider, VideoRoom, VideoRoomRequest } from "./types.js";

export class JitsiVideoProvider implements VideoProvider {
  readonly id = "jitsi" as const;

  async createProtectedRoom(input: VideoRoomRequest): Promise<VideoRoom> {
    if (!env.VIDEO_ENABLED) {
      throw new AppError(503, "VIDEO_DISABLED", "Online classrooms are not enabled.");
    }

    const roomName = `TuitionConnect-${input.classScheduleId.replaceAll("-", "")}-${randomBytes(4).toString("hex")}`;
    return {
      provider: "jitsi",
      roomName,
      joinUrl: `https://${env.JITSI_DOMAIN}/${roomName}`,
    };
  }

  async issueJoinAccess(): Promise<{ allowed: boolean }> {
    if (!env.VIDEO_ENABLED) {
      throw new AppError(503, "VIDEO_DISABLED", "Online classrooms are not enabled.");
    }
    return { allowed: true };
  }
}

export function getVideoProvider(): VideoProvider {
  return new JitsiVideoProvider();
}
