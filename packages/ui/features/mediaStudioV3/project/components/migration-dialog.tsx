
import {
	Dialog,
	DialogBody,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@v3/components/ui/dialog";
import { useEditor } from "@v3/editor/use-editor";
import { Loader2 } from "@ui/icons/lucide";

export function MigrationDialog() {
	const editor = useEditor();
	const migrationState = editor.project.getMigrationState();

	if (!migrationState.isMigrating) return null;

	const title = migrationState.projectName
		? "Updating project"
		: "Updating projects";
	const description = migrationState.projectName
		? `Upgrading "${migrationState.projectName}" from v${migrationState.fromVersion} to v${migrationState.toVersion}`
		: `Upgrading projects from v${migrationState.fromVersion} to v${migrationState.toVersion}`;

	return (
		<Dialog open={true}>
			<DialogContent
				className="sm:max-w-md"
				onPointerDownOutside={(event) => event.preventDefault()}
				onEscapeKeyDown={(event) => event.preventDefault()}
			>
				<DialogHeader>
					<DialogTitle>{title}</DialogTitle>
					<DialogDescription>{description}</DialogDescription>
				</DialogHeader>

				<DialogBody className="items-center py-8">
					<Loader2 className="text-muted-foreground kg-loading" size={24} />
				</DialogBody>
			</DialogContent>
		</Dialog>
	);
}
