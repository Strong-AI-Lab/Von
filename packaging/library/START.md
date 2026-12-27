# Von on your computer

## Windows

1. Start [Docker Desktop](https://docs.docker.com/desktop/setup/install/windows-install/) and wait for the engine to run. Use Linux containers and a local desktop context. A university-managed computer may need IT to enable virtualisation or WSL 2. You do not need a Linux terminal.
2. Get **Von-x64.zip** for Intel or AMD, **Von-arm64.zip** for Arm from [this repository's releases](https://github.com/Strong-AI-Lab/Von/releases/latest). Ignore the automatically generated source archives. Right-click the download, choose **Extract All**, then open the extracted folder.
3. Double-click **Start Von.cmd**. The first start downloads pinned runtime components and combines them with the prepared application. Give it a few minutes. No Git, Python, database installation or model key is needed. Use a trusted download. If your device blocks the launcher, consult your administrator and leave security settings enabled.
4. Enter a new local passphrase twice (12–256 characters). Typing is hidden. Keep it in your password manager. Sign in when the browser opens, or visit http://127.0.0.1:5172/local/login on this computer.
5. Try **Save privately** with a DOI or PMID. Leave Crossref off to keep the lookup local. Reopen the same launcher whenever you want to return. Closing the browser leaves the library running.

To stop, open Terminal in the extracted folder and run
`& '.\Start Von.cmd' stop` in PowerShell. Use `status` to check it.
If you prefer to build from Git, run `.\local.cmd` in the checkout instead.

## Mac or Linux

Choose arm64 on Apple Silicon or an Arm Linux host, x64 on Intel or AMD.
Extract the ZIP. In Terminal in that folder run `sh ./local`. Open the
printed address. Use `sh ./local stop` to stop the service.

## Where your work goes

This is one private library on one Docker engine. It does not sign you in
to your research group, sync to a lab server or share papers, notes or PDFs.
To contribute today, sign in to your group's managed workspace separately
and submit a citation there. Do not expose this computer's web or database
ports. Chat and model access require a separately configured installation.

Use Docker Engine 28+ with Compose and BuildKit, a MongoDB 8 compatible CPU
(AVX on x64), a trusted computer with encrypted storage and several GB of
free disk space. Docker administrators can read the data. The download
and Git launcher share the same **von-local_local-data** volume on that
engine. Use one at a time. Before changing versions, stop the service and
securely back up that whole volume. Avoid volume removal and Docker resets.
There is no passphrase recovery service. If asked to create a new passphrase
unexpectedly, check the Docker context and volume before going further.
