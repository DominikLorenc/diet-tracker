import { OAuthClientInformationFull, OAuthClientInformationFullSchema } from '@modelcontextprotocol/sdk/shared/auth.js';
import prisma from '../lib/prisma';

export const saveOAuthClient = async (client: OAuthClientInformationFull): Promise<void> => {
    await prisma.oAuthClient.create({ data: { clientId: client.client_id, info: client } });
};

// The Json column is re-validated on the way out: the database is not trusted blindly.
export const findOAuthClient = async (clientId: string): Promise<OAuthClientInformationFull | undefined> => {
    const row = await prisma.oAuthClient.findUnique({ where: { clientId } });
    if (!row) return undefined;
    const parsed = OAuthClientInformationFullSchema.safeParse(row.info);
    return parsed.success ? parsed.data : undefined;
};
