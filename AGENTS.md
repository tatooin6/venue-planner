# Instrucciones para trabajar en venue-planner

## Formato y calidad

- Usa `.prettierrc.json` como fuente de verdad del formato. Respeta `.prettierignore`.
- Antes de finalizar cambios, formatea únicamente los archivos que hayas modificado con `npm run format:files -- ruta/al/archivo.tsx ruta/al/otro.ts`. Usa rutas explícitas y entrecomilla las que contengan espacios.
- Verifica esos mismos archivos con `npm exec -- prettier --check ruta/al/archivo.tsx ruta/al/otro.ts`.
- No reformatees archivos ajenos a la tarea. `npm run format` formatea todo el repositorio y debe reservarse para una tarea explícita de formateo global.
- `npm run format:check` comprueba el repositorio completo sin modificarlo. Si hay diferencias previas fuera del alcance de la tarea, infórmalas.
- Prettier controla el formato; Oxlint controla las reglas de lint. Para cambios de código, ejecuta `npm run lint`, `npm test` y `npm run build` según corresponda al alcance. El build ya incluye TypeScript (`tsc -b`), por lo que no dupliques esa comprobación.
- Usa la versión de Prettier instalada en el proyecto. No añadas plugins ni desactives reglas para resolver diferencias de formato sin una necesidad concreta.
- No formatees archivos generados, dependencias ni archivos ignorados. Prettier sin plugins no formatea SQL: conserva el estilo de las migraciones existentes.

## Permisos

- Ejecuta las comprobaciones y el formateo de los archivos de la tarea dentro de los permisos disponibles.
- Si el entorno bloquea una ejecución o escritura, solicita autorización mediante el mecanismo de permisos de Codex e indica la acción concreta. Este archivo no modifica los permisos del sistema ni autoriza a eludirlos.
