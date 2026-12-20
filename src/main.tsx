import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
import '@fontsource-variable/instrument-sans';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import './style.css';
import { LanguageProvider } from './i18n/language';
import { Layout, Loading, PageError } from './Layout';
import { Setup } from './setup/Setup';
import { Races } from './races/Races';
import { RacePage } from './races/RacePage';
import { Join } from './races/Join';
import { api } from './api';
import { loadRace } from './sync/useBoard';

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      {
        errorElement: <PageError />,
        HydrateFallback: Loading,
        children: [
          { index: true, element: <Setup /> },
          { path: 'new/:phones/:choice?/:station?', element: <Setup /> },
          { path: 'join', element: <Join /> },
          { path: 'races', loader: api.list, element: <Races /> },
          {
            path: 'races/:id',
            loader: ({ params }) => loadRace(params.id!),
            // Screen changes inside an event keep the same live station session.
            shouldRevalidate: ({ currentParams, nextParams }) => currentParams.id !== nextParams.id,
            element: <RacePage />,
          },
          { path: '*', element: <PageError /> },
        ],
      },
    ],
  },
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LanguageProvider>
      <RouterProvider router={router} />
    </LanguageProvider>
  </StrictMode>,
);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const build = new URL(import.meta.url).pathname;
  navigator.serviceWorker.register('/offline.js?build=' + encodeURIComponent(build)).catch(() => {
    // Online timing still works in browsers that disallow an offline cache.
  });
}
