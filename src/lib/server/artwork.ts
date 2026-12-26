// Only fetch the two published PNGs. No visitor data goes to the artwork provider.
const sources = {
  runner: "https://cdn.pixabay.com/photo/2014/04/03/10/55/runner-311737_1280.png",
  squat: "https://cdn.pixabay.com/photo/2014/03/12/00/55/sport-285773_1280.png",
};

export async function fetchArtwork(name: keyof typeof sources) {
  try {
    const image = await fetch(sources[name], {
      cache: "force-cache", redirect: "error", signal: AbortSignal.timeout(7000),
    });
    if (image.ok && image.headers.get("content-type")?.split(";")[0] === "image/png") {
      return new Response(image.body, {
        headers: {
          "Content-Type": "image/png",
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "public, max-age=86400, s-maxage=604800",
        },
      });
    }
  } catch {
    // The preview can still show its local fallback.
  }
  return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
}
