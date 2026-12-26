// ---------- React, como módulo ----------
// React 18 no publica un archivo que el navegador pueda importar: el suyo (UMD, librerias/react-18.3.1/) deja React en una
// global. Este adaptador lo carga y lo reexporta con los nombres de siempre, así que ninguna pantalla se entera
// (documentacion/arquitectura.md, «Las librerías»).
//
// Va fuera de librerias/ a propósito: aquello no cambia nunca y el service worker lo sirve del aparato sin preguntar; esto
// es código nuestro, puede cambiar sin que cambie la versión de React, y una copia vieja dejaría la pantalla en blanco.
import "../librerias/react-18.3.1/react.production.min.js";

const React = globalThis.React;

// El archivo de react-dom busca React en `globalThis.React`, que ya está; el de lucide-react, en `globalThis.react`, en
// minúscula. Se pone aquí y no en su adaptador: en un módulo, los `import` se ejecutan antes que el resto del archivo, así
// que allí llegaría tarde. Por eso los otros dos importan este antes que su librería.
globalThis.react = React;

export default React;

// Todo lo que trae React 18.3.1 menos sus tripas (`__SECRET_INTERNALS…`). La lista es fija para esta versión; un caso de
// validacion/ («Las librerías») comprueba que no falta ninguna.
export const {
  Children, Component, Fragment, Profiler, PureComponent, StrictMode, Suspense, act, cloneElement, createContext,
  createElement, createFactory, createRef, forwardRef, isValidElement, lazy, memo, startTransition, unstable_act,
  useCallback, useContext, useDebugValue, useDeferredValue, useEffect, useId, useImperativeHandle, useInsertionEffect,
  useLayoutEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore, useTransition, version,
} = React;
