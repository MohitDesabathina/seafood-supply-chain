import {build} from "esbuild";
await build({entryPoints:["ui/main.jsx"],outfile:".runtime/app.js",bundle:true,minify:true,jsx:"automatic",
  platform:"browser",target:"es2022",legalComments:"inline"});
