# PixiJS réduit

`docs/vendor/pixi-gl.min.js` = PixiJS 8.24.0 (licence MIT), réduit au rendu WebGL (300 Ko au lieu de 920 Ko).

Pour le refaire : dans un dossier vide, `npm init -y && npm install pixi.js@8.24.0 esbuild@0.28.2`, copier `entry.mjs`, puis

    npx esbuild entry.mjs --bundle --format=iife --global-name=PIXI --minify --target=es2020 --legal-comments=none --outfile=pixi-gl.min.js
