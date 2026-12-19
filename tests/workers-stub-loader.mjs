export async function resolve(specifier, context, nextResolve) {
  if (specifier === "cloudflare:workers") {
    return {
      shortCircuit: true,
      url: new URL("./stubs/cloudflare-workers.js", import.meta.url).href,
    };
  }
  return nextResolve(specifier, context);
}
