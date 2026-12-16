import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from catalog import build, GENERAL
from subjects import IT, SUBJECTS, EXTRA

class CatalogTest(unittest.TestCase):
    def setUp(self):
        tmp=TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.base=Path(tmp.name)
    def add(self,name,content="Example"):
        p=self.base/name
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(content,encoding="utf-8")
        return p
    def grades(self):
        return build(self.base)[0]["grades"]
    def rows(self):
        return self.grades()[0]["items"]
    def test_empty(self):
        self.assertEqual(self.rows(),[])
        self.assertEqual(len(self.grades()),1)
        self.assertEqual(len(self.grades()[0]["subjects"]),13)
        self.assertEqual(len(self.grades()[0]["extra"]),3)
    def test_update_rename_delete(self):
        f=self.add("5/Математика/Санҷишҳо/Масъалаи №1.DOCX","one")
        item=self.rows()[0]
        self.assertEqual(item["title"],"Масъалаи №1")
        self.assertEqual(item["kind"],"Санҷишҳо")
        f.write_text("two")
        other=self.rows()[0]
        self.assertEqual(item["id"],other["id"])
        self.assertNotEqual(item["rev"],other["rev"])
        f=f.rename(f.with_name("Масъалаи №2.docx"))
        self.assertEqual([r["title"] for r in self.rows()],["Масъалаи №2"])
        f.unlink()
        self.assertEqual(self.rows(),[])
    def test_excludes(self):
        for p in [".hidden/secret.docx","app/icon.png","tools/test.txt","5/.drafts/x.pdf",
                  "5/~$work.docx","5/foo.exe","4/Математика/one.docx","5/README.md","5/a/.gitkeep"]:
            self.add(p)
        self.add("5/b.txt","")
        (self.base/"5/link.docx").symlink_to(self.base/".hidden/secret.docx")
        self.assertEqual(self.rows(),[])
    def test_duplicate_names_are_distinct(self):
        for folder in ("Математика","Адабиёт"):
            self.add("5/"+folder+"/Дарс #1 & 2.PPTX")
        self.assertEqual(len(set(d["id"] for d in self.rows())),2)
    def test_unfiled_and_nested(self):
        self.add("Book.DOC")
        self.add("Маводҳо/Синфи 5/Информатика/Тестҳо/Намуна_1.XLSX")
        self.add("5/Дигар/Ном.pdf")
        self.assertEqual(len(self.rows()),3)
        self.assertEqual([r["subject"] for r in self.rows()].count(GENERAL),2)
        self.assertTrue(any(r["title"]=="Намуна 1" and r["subject"]==IT for r in self.rows()))
    def test_no_early_release(self):
        self.add("6/География/Дарс.docx")
        self.add("5/READY","OK")
        for subject in SUBJECTS[5][:-1]+EXTRA:
            self.add("5/"+subject+"/Дарс.docx")
        self.assertEqual(len(self.grades()),1)
        (self.base/"5/READY").unlink()
        self.add("5/"+SUBJECTS[5][-1]+"/Дарс.docx")
        self.assertEqual(len(self.grades()),1)
        self.add("5/READY","OK\n")
        self.assertEqual([g["grade"] for g in self.grades()],[5,6])
    def test_full_sequence(self):
        for grade in range(5,12):
            for subject in SUBJECTS[grade]:
                self.add(str(grade)+"/"+subject+"/Мавзӯъ.doc")
            self.add(str(grade)+"/READY","OK")
            self.assertEqual([g["grade"] for g in self.grades()],list(range(5,grade+1)))
    def test_disable_snippets(self):
        self.add("5/Note.txt","A very long example message repeated. "*20)
        self.assertTrue(self.rows()[0]["excerpt"])
        self.assertFalse(build(self.base,False)[0]["grades"][0]["items"][0]["excerpt"])

if __name__=="__main__":unittest.main()
