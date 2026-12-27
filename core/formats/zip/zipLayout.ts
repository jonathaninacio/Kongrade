/**
 * The numbers of the zip format.
 *
 * A zip file has three parts. First come its files, each with a small header before its bytes. Then comes the list of
 * the files, where each entry says where the file is. At the end, a last record says where the list is.
 */

/** The number at the start of each part, and the size of its header in bytes. */
export const FILE_HEADER = { signature: 0x04034b50, size: 30 } as const;
export const LIST_ENTRY = { signature: 0x02014b50, size: 46 } as const;
export const END_RECORD = { signature: 0x06054b50, size: 22 } as const;

/** How the bytes of a file are written. */
export const METHOD = { stored: 0, deflate: 8 } as const;

/** The bits that describe a file. */
export const FLAG = { encrypted: 0x0001, sizesAfterData: 0x0008, utf8Name: 0x0800 } as const;
