/**
 * A small standalone HTML page with the Seego look (unsubscribe, votes).
 *
 * Seego charte, same values as the e-mail templates. Copied from `packages/ui/src/colors.ts`
 * (`palette`, `colors.ink`): @seego/ui ships TypeScript sources the compiled API cannot load.
 */
export const brandedPage = (title: string, body: string) => `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light"><meta name="robots" content="noindex">
<title>${title} – Seego</title>
<style>
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px;padding:32px 16px;background:#F7F0E8;color:#22090F;font-family:'Hanken Grotesk',Arial,Helvetica,sans-serif}
.logo{font-family:Georgia,'Times New Roman',serif;font-size:30px;line-height:34px;color:#5C1426;text-decoration:none}
.logo i{font-style:italic}.logo span{color:#F08A5D}
main{width:100%;max-width:440px;background:#5C1426;border-radius:20px;padding:40px 32px;text-align:center}
h1{margin:0 0 14px;font-family:Georgia,'Times New Roman',serif;font-weight:normal;font-size:34px;line-height:40px;color:#F7F0E8}
p{margin:0 0 24px;font-size:16px;line-height:24px;color:#F5C6A8}
p b{color:#F7F0E8}
p:last-child{margin-bottom:0}
button,.cta{display:inline-block;background:#F08A5D;color:#22090F;border:0;border-radius:28px;padding:16px 28px;font:bold 16px/20px 'Hanken Grotesk',Arial,Helvetica,sans-serif;cursor:pointer;text-decoration:none}
button:focus-visible,.cta:focus-visible{outline:3px solid #F5C6A8;outline-offset:3px}
footer{font-size:13px;line-height:20px;color:#6A5055}
footer a{color:#5C1426}
</style></head>
<body>
<a class="logo" href="https://www.seego.fr">See<i>go</i><span>.</span></a>
<main><h1>${title}</h1>${body}</main>
<footer><a href="https://www.seego.fr">seego.fr</a> · Planifie tes voyages à plusieurs</footer>
</body></html>`;
