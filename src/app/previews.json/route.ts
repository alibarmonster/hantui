import { allPreviews } from "@/lib/docs/previews";

/** Which demo each component previews with. The command palette reads it when it first opens. */
export const dynamic = "force-static";

export async function GET() {
  return Response.json(await allPreviews());
}
