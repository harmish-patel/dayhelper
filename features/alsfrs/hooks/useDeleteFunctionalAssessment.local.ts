// Placeholder until "Local: ALSFRS-R" (see useAlsfrsVisits.local.ts).
export function useDeleteFunctionalAssessment() {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const remove = async (id: string): Promise<'removed' | 'failed'> => 'failed';
  return { remove, removing: false };
}
