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
          { path: 'races/:id', loader: ({ params }) => api.get(params.id!), element: <RacePage /> },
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
