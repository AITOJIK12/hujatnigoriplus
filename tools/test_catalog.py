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
        self.assertEqual([g["grade"] for g in self.grades()],list(range(5,12)))
        self.assertEqual(len(self.grades()[0]["subjects"]),13)
        self.assertEqual(len(self.grades()[0]["extra"]),3)
    def test_update_rename_delete(self):
        f=self.add("5/Математика/Санҷишҳо/Масъалаи №1.DOCX","one")
        item=self.rows()[0]
        self.assertEqual(item["title"],"Масъалаи №1.DOCX")
        self.assertEqual(item["kind"],"Санҷишҳо")
        f.write_text("two")
        other=self.rows()[0]
        self.assertEqual(item["id"],other["id"])
        self.assertNotEqual(item["rev"],other["rev"])
        f=f.rename(f.with_name("Масъалаи №2.docx"))
        self.assertEqual([r["title"] for r in self.rows()],["Масъалаи №2.docx"])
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
        self.assertTrue(any(r["title"]=="Намуна_1.XLSX" and r["subject"]==IT for r in self.rows()))
    def test_grade_eleven_first(self):
        f = self.add("11/Астрономия/Осмон__№1.PDF")
        grades=self.grades()
        self.assertEqual([g["grade"] for g in grades],list(range(5,12)))
        self.assertEqual([len(g["items"]) for g in grades], [0,0,0,0,0,0,1])
        self.assertEqual(grades[6]["items"][0]["title"],f.name)
        f.unlink()
        self.assertEqual([len(g["items"]) for g in self.grades()],[0]*7)
    def test_all_subjects_and_extras(self):
        for n in (11,8,6,9,7,5,10):
            for name in SUBJECTS[n]+EXTRA:
                self.add(f"{n}/{name}/Мавод__№1  Ӯ.dOcX")
        grades=self.grades()
        ids=set()
        for g in grades:
            grade=g["grade"]
            refs=SUBJECTS[grade]+EXTRA
            self.assertEqual(g["subjects"],SUBJECTS[grade])
            self.assertEqual(g["extra"],EXTRA)
            self.assertEqual(len(g["items"]),len(refs))
            self.assertEqual({r["subject"] for r in g["items"]},set(refs))
            self.assertTrue(all(r["title"]=="Мавод__№1  Ӯ.dOcX" for r in g["items"]))
            ids.update(r["id"] for r in g["items"])
        self.assertEqual(len(ids),sum(len(refs)+len(EXTRA) for refs in SUBJECTS.values()))
    def test_installer_excluded_and_user_archives_allowed(self):
        self.add("Mavodhoi_Omuzgor_5-11_GitHub.zip")
        self.add("7/Алгебра/Бахш.zip")
        self.add("5/READY","OK")
        self.assertEqual([len(g["items"]) for g in self.grades()], [0,0,1,0,0,0,0])
    def test_move_across_grades(self):
        f=self.add("10/Физика/Рӯшноӣ.pdf")
        self.assertEqual(len(self.grades()[5]["items"]),1)
        other=self.base/"8/Физика"/f.name
        other.parent.mkdir(parents=True)
        f.rename(other)
        self.assertEqual([len(g["items"]) for g in self.grades()], [0,0,0,1,0,0,0])
    def test_same_name_across_grades(self):
        for n in range(5,12):
            self.add(f"{n}/{IT}/Мавзӯъ.docx")
        grades=self.grades()
        self.assertEqual([len(g["items"]) for g in grades],[1]*7)
        self.assertEqual(len({g["items"][0]["id"] for g in grades}),7)
    def test_verbatim_filename_and_tracked_only(self):
        name="Дарс__№1  (А) — Ӯ & # + 100%.dOcX"
        file="5/Забони модарӣ/Нақшаҳои дарсӣ/"+name
        self.add(file)
        self.add("5/Набояд пайдо шавад.docx")
        self.assertEqual(build(self.base,tracked=set())[0]["grades"][0]["items"],[])
        rows=build(self.base,tracked={file})[0]["grades"][0]["items"]
        self.assertEqual([r["title"] for r in rows],[name])
        self.assertEqual(rows[0]["section"],"lessons")
    def test_section_and_exact_case(self):
        checks={"Нақшаҳои тақвимӣ":"calendar","Нақшаҳои дарсӣ":"lessons",
                "Соатҳои тарбиявӣ":"class","Саволномаҳо":"quiz",
                "Айёниятҳо":"visual","Презентатсияҳо":"slides","Ҳуҷҷатҳо":"docs","Сенарияҳо":"events"}
        for name in checks:self.add("5/Математика/"+name+"/a.PdF")
        self.assertEqual({row["kind"]:row["section"] for row in self.rows()},checks)
    def test_disable_snippets(self):
        self.add("5/Note.txt","A very long example message repeated. "*20)
        self.assertTrue(self.rows()[0]["excerpt"])
        self.assertFalse(build(self.base,False)[0]["grades"][0]["items"][0]["excerpt"])

if __name__=="__main__":unittest.main()
