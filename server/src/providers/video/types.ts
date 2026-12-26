export interface VideoRoomRequest {
  classScheduleId: string;
  teacherUserId: string;
  parentUserId: string;
}

export interface VideoRoom {
  provider: "jitsi";
  roomName: string;
  joinUrl: string;
}

export interface VideoProvider {
  readonly id: "jitsi";
  createProtectedRoom(input: VideoRoomRequest): Promise<VideoRoom>;
  issueJoinAccess(roomName: string, userId: string): Promise<{ allowed: boolean }>;
}
