4200# Local Runtime Designer

Connect the LogicAppsUX standalone designer to the local StandardRuntimeHost for end-to-end development and testing.

## Prerequisites

1. **StandardRuntimeHost running** - Start the local runtime from `BPM/tools/devtools/be-runtime-local`:
   ```powershell
   cd BPM/tools/devtools/be-runtime-local
   .\scripts\start-runtime.ps1
   ```

2. **Azurite running** - The runtime requires Azure Storage emulator:
   ```powershell
   # Usually started automatically, but if not:
   azurite --silent --location .azurite
   ```

## Usage

1. Start the standalone designer:
   ```bash
   cd LogicAppsUX
   pnpm run dev
   ```

2. Open http://localhost:4200 in your browser

3. In the settings panel, select **Environment: Local Runtime**

4. The designer will connect to the runtime at `localhost:7071` and list available workflows

5. Select a workflow from the dropdown to start editing

## Features

- **Live workflow editing** - Edit workflows running in the local runtime
- **Workflow triggering** - Trigger workflows directly from the command bar
- **Run history** - View execution history (toggle with "View Runs" button)
- **Runtime status** - Green indicator shows connection status

## Architecture

```
┌─────────────────────────┐     ┌───────────────────────────────┐
│   LogicAppsUX (4200)    │     │  StandardRuntimeHost (7071)   │
│                         │     │                               │
│  ┌───────────────────┐  │     │  ┌─────────────────────────┐  │
│  │ LocalRuntime      │  │     │  │ /runtime/webhooks/      │  │
│  │ Designer          │◄─┼─────┼──│ workflow/api/management │  │
│  │                   │  │     │  └─────────────────────────┘  │
│  └───────────────────┘  │     │                               │
│           │             │     │  ┌─────────────────────────┐  │
│           ▼             │     │  │ workflows/              │  │
│  ┌───────────────────┐  │     │  │  ├─ BasicStateful/      │  │
│  │ Vite Proxy        │  │     │  │  ├─ AgentWorkflow/      │  │
│  │ /localRuntime/*   │──┼─────┼──│  └─ ...                 │  │
│  └───────────────────┘  │     │  └─────────────────────────┘  │
└─────────────────────────┘     └───────────────────────────────┘
```

## API Endpoints

The designer communicates with the runtime through these endpoints:

| Endpoint | Description |
|----------|-------------|
| `GET /runtime/webhooks/workflow/api/management/workflows` | List workflows |
| `GET /runtime/webhooks/workflow/api/management/workflows/{name}` | Get workflow definition |
| `POST /runtime/webhooks/workflow/api/management/workflows/{name}/triggers/{trigger}/run` | Trigger workflow |
| `GET /runtime/webhooks/workflow/api/management/workflows/{name}/runs` | List runs |

## Troubleshooting

### "Cannot connect to local runtime"
- Ensure StandardRuntimeHost is running on port 7071
- Check Azurite is running (storage dependency)
- Try refreshing the page

### Workflow not loading
- Check browser console for errors
- Verify the workflow exists in `BPM/tools/devtools/be-runtime-local/workflows/`
- Try clicking the Refresh button in the command bar

### Changes not saving
- Currently, workflow changes are saved in the designer only
- To persist changes, copy the JSON from code view to the workflow file

## Development

The Local Runtime Designer consists of:

- `localRuntimeDesigner.tsx` - Main designer component
- `commandBar.tsx` - Workflow selector and actions
- `httpClient.ts` - HTTP client for runtime API calls
- `commandBar.css` - Styling for the command bar
