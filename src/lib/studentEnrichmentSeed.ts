/**
 * Data rujukan rasmi murid daripada fail SENARAI_NAMA_MURID__1__0552de81.pdf
 * (65 murid: No. Kad Pengenalan, Tarikh Lahir, Tahun/Umur 2027 & No. Kad OKU).
 * Padanan dibuat mengikut nama murid sahaja — kelas sedia ada TIDAK diubah.
 */
export interface StudentPdfEnrichmentRow {
  nama: string;
  noKp: string;
  tarikhLahir: string;
  noOku: string;
  tahunLahir: number;
  umur2027: number;
}

export const STUDENT_PDF_ENRICHMENT_DATA: StudentPdfEnrichmentRow[] = [
  { nama: 'ABDUL RAHMAN BIN SHAMSUL', noKp: '100809-02-0689', tarikhLahir: '2010-08-09', noOku: 'LD020713000201', tahunLahir: 2010, umur2027: 17 },
  { nama: 'AHMAD AAZAD BIN JEMAIN', noKp: '120220-02-0529', tarikhLahir: '2012-02-20', noOku: 'LD020719000239', tahunLahir: 2012, umur2027: 15 },
  { nama: 'AHMAD SHAHIR BIN ABDUL HADI', noKp: '130827-02-0479', tarikhLahir: '2013-08-27', noOku: 'LD020718000097', tahunLahir: 2013, umur2027: 14 },
  { nama: 'AIDIL SYAWAL BIN SYAH REZAL', noKp: '130817-02-0811', tarikhLahir: '2013-08-17', noOku: 'LD020724000103', tahunLahir: 2013, umur2027: 14 },
  { nama: 'AMIRUL HAKIMI BIN NORDIN', noKp: '110224-02-0201', tarikhLahir: '2011-02-24', noOku: 'LD020720000009', tahunLahir: 2011, umur2027: 16 },
  { nama: 'AMMAR AFIFF BIN AMIRUL AMRI', noKp: '101113-02-0351', tarikhLahir: '2010-11-13', noOku: 'LD020723000384', tahunLahir: 2010, umur2027: 17 },
  { nama: 'AZRIL DANIAL BIN MOHD ARIFF', noKp: '120202-02-1325', tarikhLahir: '2012-02-02', noOku: 'LD020723000121', tahunLahir: 2012, umur2027: 15 },
  { nama: 'CAHAYA IZZATI BINTI ZAINAL ARIFFIN', noKp: '130829-02-0966', tarikhLahir: '2013-08-29', noOku: 'LD020723000096', tahunLahir: 2013, umur2027: 14 },
  { nama: 'HUSAIN BIN RADHI', noKp: '081223-77-0019', tarikhLahir: '2008-12-23', noOku: 'LD020721000029', tahunLahir: 2008, umur2027: 19 },
  { nama: 'ISKANDAR ZULKARNAIN BIN SAHIMI', noKp: '090607-02-0641', tarikhLahir: '2009-06-07', noOku: 'LD020718000040', tahunLahir: 2009, umur2027: 18 },
  { nama: 'KEOH POH WEI', noKp: '081120-02-0434', tarikhLahir: '2008-11-20', noOku: 'LD020717000163', tahunLahir: 2008, umur2027: 19 },
  { nama: 'KHOH CHUN FEI', noKp: '120828-02-0877', tarikhLahir: '2012-08-28', noOku: 'LD020318000038', tahunLahir: 2012, umur2027: 15 },
  { nama: 'KHOH CHUN SEN', noKp: '100131-02-0393', tarikhLahir: '2010-01-31', noOku: 'LD020318000015', tahunLahir: 2010, umur2027: 17 },
  { nama: 'MOHAMMAD AZIZAN BIN MOHAMMAD MAZWAN', noKp: '130113-10-0215', tarikhLahir: '2013-01-13', noOku: 'LD020725000302', tahunLahir: 2013, umur2027: 14 },
  { nama: 'MUHAMMAD ABEED NAUFAL BIN MOHD NAZREEN', noKp: '121109-02-0605', tarikhLahir: '2012-11-09', noOku: 'LD020719000240', tahunLahir: 2012, umur2027: 15 },
  { nama: 'MUHAMMAD ADIB BIN ZULKEFLI', noKp: '131002-02-0225', tarikhLahir: '2013-10-02', noOku: 'LD020718000076', tahunLahir: 2013, umur2027: 14 },
  { nama: 'MUHAMMAD ADIB MUQRI BIN ROSLI', noKp: '110902-02-0957', tarikhLahir: '2011-09-02', noOku: 'LD020722000082', tahunLahir: 2011, umur2027: 16 },
  { nama: 'MUHAMMAD AFIF BIN MOHD ZAINI', noKp: '080705-02-0865', tarikhLahir: '2008-07-05', noOku: 'LD020713000353', tahunLahir: 2008, umur2027: 19 },
  { nama: 'MUHAMMAD AFIF SYAHMI BIN AZIZY', noKp: '100119-02-0497', tarikhLahir: '2010-01-19', noOku: 'LD020718000040', tahunLahir: 2010, umur2027: 17 },
  { nama: 'MUHAMMAD AFIQ DANIEL BIN ARIS', noKp: '131025-02-0789', tarikhLahir: '2013-10-25', noOku: 'LD02072200244', tahunLahir: 2013, umur2027: 14 },
  { nama: 'MUHAMMAD AIMAN MALIKKI BIN MOHD JEFFREY', noKp: '090707-02-1027', tarikhLahir: '2009-07-07', noOku: 'LD020717000261', tahunLahir: 2009, umur2027: 18 },
  { nama: 'MUHAMMAD AIREL LUTFIE BIN MOHD YUSRI', noKp: '120612-02-0579', tarikhLahir: '2012-06-12', noOku: 'LD020320000003', tahunLahir: 2012, umur2027: 15 },
  { nama: 'MUHAMMAD AJWAD BIN ROSLE', noKp: '121229-02-0167', tarikhLahir: '2012-12-29', noOku: 'LD020313000015', tahunLahir: 2012, umur2027: 15 },
  { nama: 'MUHAMMAD AKMAL HAKIM BIN MOHD SYAFARUL', noKp: '110925-02-0503', tarikhLahir: '2011-09-25', noOku: 'LD020718000235', tahunLahir: 2011, umur2027: 16 },
  { nama: 'MUHAMAD AMIRUL AZIZI BIN NASRUDIN', noKp: '131029-03-1637', tarikhLahir: '2013-10-29', noOku: 'LD020725000051', tahunLahir: 2013, umur2027: 14 },
  { nama: 'MUHAMMAD AMIRUL SYAZWAN BIN AHMAD', noKp: '090312-07-0385', tarikhLahir: '2009-03-12', noOku: 'LD020717000151', tahunLahir: 2009, umur2027: 18 },
  { nama: 'MUHAMMAD AQIF RAYYAN BIN TARMIZI', noKp: '090930-02-0457', tarikhLahir: '2009-09-30', noOku: 'LD020718000029', tahunLahir: 2009, umur2027: 18 },
  { nama: 'MUHAMMAD AQIL RAYYAN BIN NOR AZMAN', noKp: '100821-02-0163', tarikhLahir: '2010-08-21', noOku: 'LD020719000192', tahunLahir: 2010, umur2027: 17 },
  { nama: 'MUHAMMAD ARSYAD BIN AMROL RIZAL', noKp: '120629-02-0663', tarikhLahir: '2012-06-29', noOku: 'LD020722000071', tahunLahir: 2012, umur2027: 15 },
  { nama: 'MUHAMMAD ASYRAF FAHMI BIN MOHD ZULKIFLI', noKp: '110102-08-0417', tarikhLahir: '2011-01-02', noOku: 'LD020718000051', tahunLahir: 2011, umur2027: 16 },
  { nama: 'MUHAMMAD AUF BIN HILMY', noKp: '090412-02-0983', tarikhLahir: '2009-04-12', noOku: 'LD020718000027', tahunLahir: 2009, umur2027: 18 },
  { nama: 'MUHAMMAD DANIAL AMMAR BIN MOHD AZHAR', noKp: '121013-02-0651', tarikhLahir: '2012-10-13', noOku: 'LD020322000009', tahunLahir: 2012, umur2027: 15 },
  { nama: 'MUHAMMAD DANISH BIN MOHD FAIZAL', noKp: '091105-08-0219', tarikhLahir: '2009-11-05', noOku: 'LD020724000206', tahunLahir: 2009, umur2027: 18 },
  { nama: 'MUHAMMAD FARIEZ EZZULFY BIN MOHD FARIZUL', noKp: '100924-02-0027', tarikhLahir: '2010-09-24', noOku: 'LD020718000046', tahunLahir: 2010, umur2027: 17 },
  { nama: 'MUHAMMAD FIRDAUS BIN MOHD YUSUF', noKp: '110104-01-0017', tarikhLahir: '2011-01-04', noOku: 'LD020322000030', tahunLahir: 2011, umur2027: 16 },
  { nama: 'MUHAMMAD HAIDIEL AZUAR BIN AHMAD', noKp: '080728-02-0833', tarikhLahir: '2008-07-28', noOku: 'LD020716000018', tahunLahir: 2008, umur2027: 19 },
  { nama: 'MUHAMMAD HAIKAL AYMAN BIN ROSHAIDI', noKp: '091015-02-0837', tarikhLahir: '2009-10-15', noOku: 'LD020718000045', tahunLahir: 2009, umur2027: 18 },
  { nama: 'MUHAMMAD HAZIQ IMAN BIN MOHD FATHI', noKp: '111128-02-0759', tarikhLahir: '2011-11-28', noOku: 'LD020719000136', tahunLahir: 2011, umur2027: 16 },
  { nama: 'MUHAMMAD IQBAL FAIZ BIN JAMIL', noKp: '100424-02-0573', tarikhLahir: '2010-04-24', noOku: 'LD020718000052', tahunLahir: 2010, umur2027: 17 },
  { nama: 'MUHAMMAD IQBAL IZZAT BIN JAMIL', noKp: '100424-02-0565', tarikhLahir: '2010-04-24', noOku: 'LD020718000069', tahunLahir: 2010, umur2027: 17 },
  { nama: 'MUHAMMAD IRFAN BIN SHAMSUDDIN', noKp: '110118-02-0929', tarikhLahir: '2011-01-18', noOku: 'LD020718000224', tahunLahir: 2011, umur2027: 16 },
  { nama: 'MUHAMMAD KHALISH AMSYAR BIN AZLIN AIDID', noKp: '130216-02-0357', tarikhLahir: '2013-02-16', noOku: 'LD020324000017', tahunLahir: 2013, umur2027: 14 },
  { nama: 'MUHAMMAD KHALISH FAHEEM BIN MOHD FAZLI', noKp: '130311-02-0259', tarikhLahir: '2013-03-11', noOku: 'LD020320000009', tahunLahir: 2013, umur2027: 14 },
  { nama: 'MUHAMMAD KHAWARIZMI ZHARFAN BIN MOHD ROZI', noKp: '121130-02-0407', tarikhLahir: '2012-11-30', noOku: 'LD020720000113', tahunLahir: 2012, umur2027: 15 },
  { nama: 'MUHAMMAD NURHAFIZ BIN MOHD HALIM', noKp: '100131-02-0721', tarikhLahir: '2010-01-31', noOku: 'LD020723000172', tahunLahir: 2010, umur2027: 17 },
  { nama: 'MUHAMMAD QAYYUM MU\'AZZ BIN ABDULLAH', noKp: '110809-02-0821', tarikhLahir: '2011-08-09', noOku: 'LD020719000243', tahunLahir: 2011, umur2027: 16 },
  { nama: 'MUHAMMAD SYAHPUTRA BIN KHAIRUL ANUAR', noKp: '110328-02-1305', tarikhLahir: '2011-03-28', noOku: 'LD020718000164', tahunLahir: 2011, umur2027: 16 },
  { nama: 'MUHAMMAD ZULHELMI BIN ADANAN', noKp: '081027-02-0579', tarikhLahir: '2008-10-27', noOku: 'LD020718000028', tahunLahir: 2008, umur2027: 19 },
  { nama: 'NAUFAL HAZIQ BIN AZIZI', noKp: '101113-02-1725', tarikhLahir: '2010-11-13', noOku: 'LD020718000043', tahunLahir: 2010, umur2027: 17 },
  { nama: 'NUR ADAWIYAH FITRIYAH BINTI MUHAMMAD RIDZUAN', noKp: '130813-02-0590', tarikhLahir: '2013-08-13', noOku: 'MD020720000003', tahunLahir: 2013, umur2027: 14 },
  { nama: 'NUR AIRIS SYAZWANA BINTI AZIZY', noKp: '080326-02-0312', tarikhLahir: '2008-03-26', noOku: 'LD020714000049', tahunLahir: 2008, umur2027: 19 },
  { nama: 'NUR AMIRA NAJWA BINTI SOBRI', noKp: '130822-02-0998', tarikhLahir: '2013-08-22', noOku: 'LD020719000367', tahunLahir: 2013, umur2027: 14 },
  { nama: 'NUR AUNI MADIHAH BINTI ABDULLAH', noKp: '130503-02-0552', tarikhLahir: '2013-05-03', noOku: 'LD020723000312', tahunLahir: 2013, umur2027: 14 },
  { nama: 'NUR SYABIL AFIQ BIN MOHD NOR', noKp: '121218-02-0647', tarikhLahir: '2012-12-18', noOku: 'LD020724000401', tahunLahir: 2012, umur2027: 15 },
  { nama: 'NUR YUSRA SHAHMINA BINTI PAKROR ROZI', noKp: '110828-02-0210', tarikhLahir: '2011-08-28', noOku: 'LD020718000060', tahunLahir: 2011, umur2027: 16 },
  { nama: 'NURUL AINI ELLYANA BINTI MUHAMAD SOBRI', noKp: '121207-12-0706', tarikhLahir: '2012-12-07', noOku: 'LD020720000072', tahunLahir: 2012, umur2027: 15 },
  { nama: 'ONG RUI HONG', noKp: '130330-02-0967', tarikhLahir: '2013-03-30', noOku: 'LD020719000180', tahunLahir: 2013, umur2027: 14 },
  { nama: 'PUTERI NUR ZARIN ARISSA BINTI ZULKHAIRI', noKp: '121210-08-0178', tarikhLahir: '2012-12-10', noOku: 'LD020719000379', tahunLahir: 2012, umur2027: 15 },
  { nama: 'PUTRI NUR AINNAH BINTI MOHD NASIR', noKp: '080905-02-0552', tarikhLahir: '2008-09-05', noOku: 'LD020718000342', tahunLahir: 2008, umur2027: 19 },
  { nama: 'PUTRI NUR ZULAIKHA BINTI MOHD NASIR', noKp: '130930-02-0696', tarikhLahir: '2013-09-30', noOku: 'LD020723000031', tahunLahir: 2013, umur2027: 14 },
  { nama: 'RAYYAN AMSYAR BIN AZMI', noKp: '110908-02-1141', tarikhLahir: '2011-09-08', noOku: 'PH020715000091', tahunLahir: 2011, umur2027: 16 },
  { nama: 'SAIDATUL BASYIRAH BINTI SHOLEHELMI', noKp: '111219-02-0420', tarikhLahir: '2011-12-19', noOku: 'LD020723000114', tahunLahir: 2011, umur2027: 16 },
  { nama: 'SITI NUR BASHIRAH BINTI NASRUDIN', noKp: '120117-03-0964', tarikhLahir: '2012-01-17', noOku: 'LD020720000051', tahunLahir: 2012, umur2027: 15 },
  { nama: 'SYAHMIE UKAIL BIN MOHD SULKHAIRIE', noKp: '130515-02-1253', tarikhLahir: '2013-05-15', noOku: 'LD020722000204', tahunLahir: 2013, umur2027: 14 },
  { nama: 'UMI UMAIRAH BINTI MOHAMMAD NASSIR', noKp: '121005-02-0758', tarikhLahir: '2012-10-05', noOku: 'LD020723000185', tahunLahir: 2012, umur2027: 15 },
];

export function normalizeEnrichmentName(raw: string): string {
  return (raw || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
}

const ENRICHMENT_BY_NAME = new Map<string, StudentPdfEnrichmentRow>();
for (const row of STUDENT_PDF_ENRICHMENT_DATA) {
  ENRICHMENT_BY_NAME.set(normalizeEnrichmentName(row.nama), row);
}

export function findStudentPdfEnrichment(nama: string): StudentPdfEnrichmentRow | null {
  const key = normalizeEnrichmentName(nama);
  if (!key) return null;
  return ENRICHMENT_BY_NAME.get(key) || null;
}
