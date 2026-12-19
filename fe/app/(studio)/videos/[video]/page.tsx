import { VideoWorkspace } from "../../../../components/studio/video-library";

export default async function Page({ params }: { params: Promise<{ video: string }> }) {
  const { video } = await params;
  return <VideoWorkspace videoId={video} />;
}
