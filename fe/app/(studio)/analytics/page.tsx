import { Media } from "../../../components/studio/media";
import { Stack } from "../../../components/studio/system";
import { Insights } from "../../../components/studio/insights";
export default function Page() {
  return (
    <Stack>
      <Media page="feedback" />
      <Insights />
    </Stack>
  );
}
