export function DialogErrorBox({
  error,
}: {
  error?: string | null | undefined;
}) {
  if (!error) return null;
  return (
    <div className="bg-destructive/10 border-destructive/20 mt-4 rounded-lg border p-3">
      <p className="text-destructive text-sm">{error}</p>
    </div>
  );
}
