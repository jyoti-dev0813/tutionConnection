import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router";
import { ErrorState, LoadingState, PageHeader } from "@/components/states/async-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { api, getApiErrorMessage } from "@/services/api";

export function ClassroomPage() {
  const { id } = useParams();
  const location = useLocation();
  const backTo = location.pathname.startsWith("/teacher") ? "/teacher/schedule" : "/parent/schedule";
  const [joinUrl, setJoinUrl] = useState<string | null>(null);
  const joinedFor = useRef<string | null>(null);
  const join = useMutation({
    mutationFn: async () => (await api.post(`/schedules/${id}/join`)).data as { joinUrl: string; roomName: string },
    onSuccess: (data) => setJoinUrl(data.joinUrl),
  });

  useEffect(() => {
    if (!id || joinedFor.current === id) return;
    joinedFor.current = id;
    join.mutate();
  }, [id, join]);

  if (join.isPending && !joinUrl) return <LoadingState label="Opening classroom…" />;
  if (join.isError) return <ErrorState message={getApiErrorMessage(join.error)} />;

  return (
    <div>
      <PageHeader
        title="Online classroom"
        description="Only the assigned parent and teacher can enter this room. Leave the class when the session ends."
        actions={<Button asChild variant="outline"><Link to={backTo}>Leave class</Link></Button>}
      />
      <Card className="overflow-hidden p-0">
        {joinUrl ? (
          <iframe
            title="TuitionConnect classroom"
            src={joinUrl}
            className="h-[70vh] w-full border-0"
            allow="camera; microphone; fullscreen; display-capture"
          />
        ) : null}
      </Card>
    </div>
  );
}
