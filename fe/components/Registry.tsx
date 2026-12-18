"use client";
import { useState, type ReactNode } from "react";
import { useServerInsertedHTML } from "next/navigation";
import {
  ServerStyleSheet,
  StyleSheetManager,
  createGlobalStyle,
} from "styled-components";
const Global = createGlobalStyle`
*{box-sizing:border-box}
body{margin:0;color:#f6f7f7;background:#090909;font:15px 'Geist Variable',sans-serif;--panel:#141515;--edge:#292b2a;--soft:#a8aeab;--red:#ff2044;--lime:#deff77;--mint:#bbebdb;color-scheme:dark}
textarea,button,input,select{font:inherit;color:inherit}
a,button{cursor:pointer;color:inherit;text-decoration:none}
button{background:none;border:none}
button:disabled{cursor:progress;opacity:.65}
a:focus-visible,button:focus-visible,input:focus-visible{outline:3px solid var(--mint);outline-offset:3px}
p{margin:8px 0;line-height:1.6;color:var(--soft)}
img,video{max-width:100%}h1,h2,h3,p,button,small{overflow-wrap:anywhere} h1,h2,h3{letter-spacing:-.035em;margin:0;font-weight:560;text-wrap:balance}
h1{font-size:clamp(30px,3vw,44px)}
h2{font-size:22px}
small{color:var(--soft)}
svg{flex-shrink:0}
@media(prefers-reduced-motion:reduce){*,*:before,*:after{transition:none!important;animation:none!important;scroll-behavior:auto!important}}
`;
export default function Registry({ children }: { children: ReactNode }) {
  const [sheet] = useState(() => new ServerStyleSheet());
  useServerInsertedHTML(() => {
    const styles = sheet.getStyleElement();
    sheet.instance.clearTag();
    return <>{styles}</>;
  });
  const tree = (
    <>
      <Global />
      {children}
    </>
  );
  return typeof window === "undefined" ? (
    <StyleSheetManager sheet={sheet.instance}>{tree}</StyleSheetManager>
  ) : (
    tree
  );
}
