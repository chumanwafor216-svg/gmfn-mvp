# GSN local acceptance environment

This is local-only acceptance infrastructure. It does not change General Member Chat, deploy anything, or connect to a production database or provider.

## Commands

From the repository root:

```powershell
.\tools\local-acceptance\start.ps1
.\tools\local-acceptance\status.ps1
.\tools\local-acceptance\stop.ps1
.\tools\local-acceptance\reset.ps1 -ConfirmReset
```

`start.ps1` pins the environment to the approved local baseline, creates or starts the persistent Docker volume, applies migrations, grants the local runtime role the required database access, seeds three synthetic accounts and one synthetic community idempotently, then starts the API and Vite frontend.

The generated state, credentials and logs are stored outside the repository under `%LOCALAPPDATA%\GSN\local-acceptance`. The PostgreSQL container binds only to `127.0.0.1`; the API and frontend bind to `0.0.0.0` so a phone on the same LAN can use the printed phone URL. No firewall rule is created or weakened.

The startup output prints the buyer, seller and unrelated observer credentials. These are synthetic accounts only. Automatic WhatsApp fallback, external payment providers and production integrations are disabled.

The local environment health check is not browser or physical-device acceptance. The founder must perform those checks separately using the printed laptop and phone URLs.
