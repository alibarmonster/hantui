
/** Review only: twelve live shader posters on one page. */
export function TwelvePosters() {
  return (
    <SpecimenWall
      palettes={specimenPalettes}
      columns={3}
      renderArt={({ palette, progress }) => <RisoDotScreen palette={palette} progress={progress} className="absolute inset-0 min-h-0" />}
    />
  );
}
