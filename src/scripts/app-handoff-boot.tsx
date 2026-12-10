/**
 * Lien ouvert depuis l'app mobile : `<page>#access_token=…&from=app&return=…`
 * (les anciennes versions de l'app envoient `access_token`, `refresh_token`,
 * `token_type` sans `expires_in`).
 *
 * Exécuté dans <head> avant tout autre script : redirige vers /auth/app, qui
 * ouvre une session propre au site puis renvoie sur la page demandée. Les
 * pages ne voient donc jamais le jeton et trouvent la session déjà prête.
 *
 * Non concernés : le lien de réinitialisation du mot de passe (type=recovery)
 * et les retours OAuth (qui contiennent expires_in, sans from=app).
 */
const script = `(function(){try{
var h=location.hash;
if(!h||h.indexOf("access_token=")<0||location.pathname==="/auth/app")return;
var p=new URLSearchParams(h.slice(1));
if(p.get("type")==="recovery")return;
if(p.get("from")!=="app"&&p.get("expires_in"))return;
location.replace("/auth/app?next="+encodeURIComponent(location.pathname+location.search)+h);
}catch(e){}})();`;

export function AppHandoffBootScript() {
  // biome-ignore lint/security/noDangerouslySetInnerHtml: script statique, sans donnée utilisateur
  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}
