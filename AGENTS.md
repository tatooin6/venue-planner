# Instrucciones para trabajar en venue-planner

## Formato y calidad

- Usa `.prettierrc.json` como fuente de verdad del formato. Respeta `.prettierignore`.
- Antes de finalizar cambios, formatea únicamente los archivos que hayas modificado con `npm run format:files -- ruta/al/archivo.tsx ruta/al/otro.ts`. Usa rutas explícitas y entrecomilla las que contengan espacios.
- Verifica esos mismos archivos con `npm exec -- prettier --check ruta/al/archivo.tsx ruta/al/otro.ts`.
- No reformatees archivos ajenos a la tarea. `npm run format` formatea todo el repositorio y debe reservarse para una tarea explícita de formateo global.
- `npm run format:check` comprueba el repositorio completo sin modificarlo. Si hay diferencias previas fuera del alcance de la tarea, infórmalas.
- Prettier controla el formato y ESLint comprueba la calidad del código mediante `eslint.config.js`. Para cambios de código, ejecuta `npm run lint`, `npm test` y `npm run build` según corresponda al alcance. El build ya incluye TypeScript (`tsc -b`), por lo que no dupliques esa comprobación.
- Usa la versión de Prettier instalada en el proyecto. No añadas plugins ni desactives reglas para resolver diferencias de formato sin una necesidad concreta.
- No formatees archivos generados, dependencias ni archivos ignorados. Prettier sin plugins no formatea SQL: conserva el estilo de las migraciones existentes.

- Ejecuta `npm run lint:files -- ruta/al/archivo.tsx` para comprobar archivos específicos y `npm run lint:fix:files -- ruta/al/archivo.tsx` para aplicar correcciones automáticas a los archivos modificados. Después, ejecuta Prettier sobre esos archivos.
- Corrige los errores de lint antes de finalizar. Revisa las advertencias según su impacto y comunica las pendientes. Los comentarios explicativos y JSDoc están permitidos.
- No desactives reglas globalmente para ocultar errores. Justifica las excepciones puntuales cuando sean necesarias.

## Permisos

- Ejecuta las comprobaciones y el formateo de los archivos de la tarea dentro de los permisos disponibles.
- Si el entorno bloquea una ejecución o escritura, solicita autorización mediante el mecanismo de permisos de Codex e indica la acción concreta. Este archivo no modifica los permisos del sistema ni autoriza a eludirlos.
