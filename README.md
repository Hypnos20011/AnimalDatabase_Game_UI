# Research Expeditions

Research Expeditions is an Angular 22 browser-game foundation for the Vienna Field Institute.

## Development server

Install the existing dependencies and start the local development server:

```bash
npm install
npm start
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## API proxy

The app uses relative `/api/...` URLs. The Angular development server reads `proxy.conf.json` and forwards these requests to `https://unusualanimals.duckdns.org` with `changeOrigin` enabled, avoiding CORS requests from the browser. The animal list is fetched once per session and cached in memory and `sessionStorage`.

## Animal data and saves

The read-only API client uses `/api/animals`, `/api/animals/{id}`, and `/api/animals/{id}/images`. It does not send write requests or credentials. Animal records are normalized from the nullable API fields `commonName`, `scientificName`, `taxonomicClass`, `habitat`, `habitatTypes`, `rangeAreas`, and `rangeRegion`; `taxonomicClass` supplies the game model's `kind`. The API does not currently define the optional game facts `dangerLevel`, `activityPattern`, `skittishness`, `handlingOk`, `isEndemic`, or `endemicTo`.

The game save is stored under the versioned `rexp.save.v1` localStorage key. Invalid JSON or an unsupported save schema is replaced with a fresh institute save. Missing animal game facts use centralized defaults, and animals without a range area are not counted at any destination.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
npm run build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
npm test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
