import * as vscode from 'vscode';
import {
    LanguageClient,
    LanguageClientOptions,
    ServerOptions,
    TransportKind
} from 'vscode-languageclient/node';

let client: LanguageClient;

export async function activate(context: vscode.ExtensionContext) {
    // --- path to the Ada Language Server ---
    const config = vscode.workspace.getConfiguration('adaWriteReferences');
    const ada_config = vscode.workspace.getConfiguration('ada');
    const alsPath = config.get<string>('alsPath');
    const projectFile = ada_config.get<string>('projectFile');
    const configFile = config.get<string>('configFile');

    if (!alsPath) {
        vscode.window.showErrorMessage('Ada Language Server path is not configured. Please set "adaWriteReferences.alsPath" in your settings.');
        return;
    }
    
    if (!projectFile) {
        vscode.window.showErrorMessage('Ada Project File (.gpr) is not configured.');
        return;
    }

    if (!configFile) {
        vscode.window.showErrorMessage('Ada Config File (.json) is not configured.');
        return;
    }

    // --- Server and Client Options ---
    const serverOptions: ServerOptions = {
        command: alsPath,
        //transport: TransportKind.stdio,
        args: ["--config", configFile],
        options:{
             shell: false
        }
    };

    const clientOptions: LanguageClientOptions = {
        documentSelector: [{ scheme: 'file', language: 'ada' }],
        initializationOptions: {
            // The top-level key must be "ada".
            ada: {
                // The most critical setting is the project file.
                projectFile: projectFile,
                
                // We can include other settings from the schema here with their
                // default values if needed, but this is the minimum requirement.
                scenarioVariables: {},
                projectDiagnostics: true,
                enableIndexing: true
            }
        }
    };

    // --- 3. Create and start the client ---
    client = new LanguageClient(
        'adaWriteReferencesClient',
        'Ada Write References Client',
        serverOptions,
        clientOptions, true
    );

    // Starting the client also starts the server
    try {
        await client.start();
        vscode.window.showInformationMessage('Ada Write References Client is now active.');
    } catch (e) {
        vscode.window.showErrorMessage('Failed to start the Ada Write References Client.\npath: ',alsPath);
        return; // Do not register commands if the client fails to start
    }

    // --- 4. Register your command ---
    const disposable = vscode.commands.registerCommand('ada-write-references.find', findWriteReferences);
    context.subscriptions.push(disposable);

}

export function deactivate(): Thenable<void> | undefined {
    if (!client) {
        return undefined;
    }
    return client.stop();
}

// A standard Location from the LSP
import { Location } from 'vscode-languageserver-protocol';

// Our custom Location object that includes the alsKind property
interface AdaLocation extends Location {
    alsKind: string; // e.g., "write", "read", "declaration", etc.
}

import { TextDocumentPositionParams, ReferenceParams } from 'vscode-languageserver-protocol';

async function findWriteReferences() {
    vscode.window.showInformationMessage('Ada Write References Command Sent');
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        return;
    }

    if (!client || !client.isRunning()) {
        vscode.window.showErrorMessage("Cannot find references: The Ada Language Server is not running.");
        return;
    }

    const document = editor.document;
    const position = editor.selection.active;

    const params: ReferenceParams = {
        textDocument: { uri: document.uri.toString() },
        position: position,
        // Let's include the declaration to get as much data as possible for debugging
        context: { includeDeclaration: true } 
    };

    try {
        const results = await client.sendRequest<any[]>('textDocument/references', params); // <-- Use <any[]> for now

        if (!results || results.length === 0) {
            vscode.window.showInformationMessage('Server returned no references.');
            return;
        }

        console.log("RAW RESPONSE FROM SERVER:", JSON.stringify(results, null, 2));

        const writeReferences = results.filter(ref => 
            ref.alsKind && ref.alsKind.includes('write')
        );


        console.log(`Found ${results.length} total references.`);
        console.log(`Found ${writeReferences.length} write references after filtering.`);

        // display ALL references to confirm the rest of the code works
        const vsCodeLocations = writeReferences.map(ref => {
             const uri = vscode.Uri.parse(ref.uri);
             const range = new vscode.Range(ref.range.start.line, ref.range.start.character, ref.range.end.line, ref.range.end.character);
             return new vscode.Location(uri, range);
        });

        vscode.commands.executeCommand(
            'editor.action.showReferences',
            document.uri,
            position,
            vsCodeLocations
        );

    } catch (error) {
        console.error("The 'sendRequest' method failed:", error);
        vscode.window.showErrorMessage(`Error fetching references: ${error}. See Debug Console.`);
    }
}