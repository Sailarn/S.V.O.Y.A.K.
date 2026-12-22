/** A screen's report of the view it holds, held up against the one the server sent it last
 *  (D-223): the server's count beside the screen's, and whether the two copies match. Only
 *  said when both name the same view; a patch on its way makes the counts differ for a
 *  moment, and that is no mismatch. Nothing for a report that names no view. */
export function viewStep(
  data: Record<string, unknown>,
  sent: { rev: number; print: string } | null,
): { serverRev?: number | null; inStep?: boolean | null } {
  if (typeof data.rev !== 'number' || typeof data.print !== 'string') return {};
  if (!sent) return { serverRev: null, inStep: null };
  return { serverRev: sent.rev, inStep: data.rev === sent.rev ? data.print === sent.print : null };
}
