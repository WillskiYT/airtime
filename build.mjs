import {buildSync} from 'esbuild';import fs from 'fs';
const js=buildSync({entryPoints:['src/main.js'],bundle:true,minify:true,write:false,format:'iife',target:'es2020'}).outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
const ff=(n,w,f)=>`@font-face{font-family:"${n}";font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync('node_modules/@fontsource/'+f).toString('base64')}) format("woff2")}`;
const fonts=[ff('Tilt Neon',400,'tilt-neon/files/tilt-neon-latin-400-normal.woff2'),ff('Barlow Semi Condensed',500,'barlow-semi-condensed/files/barlow-semi-condensed-latin-500-normal.woff2'),ff('Barlow Semi Condensed',600,'barlow-semi-condensed/files/barlow-semi-condensed-latin-600-normal.woff2')].join('\n');
fs.writeFileSync('index.html',fs.readFileSync('src/index.html','utf8').replace('/*FONTS*/',()=>fonts).replace('/*JS*/',()=>js));console.log((fs.statSync('index.html').size/1024|0)+' KB');
