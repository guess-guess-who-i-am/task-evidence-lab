package main

import (
	"bytes"
	"encoding/json"
	"flag"
	"fmt"
	"os"

	"github.com/guess-guess-who-i-am/task-evidence-lab/quotecheck"
	"github.com/guess-guess-who-i-am/task-evidence-lab/tappass"
)

const usage = `Usage:
  task-evidence-files tap -tests N -pass N -fail N [-exit N] report.tap
  task-evidence-files csv sources.csv quotes.csv`

func main() { os.Exit(run(os.Args[1:])) }

func run(args []string) int {
	if len(args) == 0 {
		return problem(1, usage)
	}
	switch args[0] {
	case "-h", "--help":
		fmt.Println(usage)
		return 0
	case "tap":
		return tap(args[1:])
	case "csv":
		return csv(args[1:])
	default:
		return problem(1, usage)
	}
}

func tap(args []string) int {
	var claim tappass.Counts
	f := flag.NewFlagSet("tap", flag.ContinueOnError)
	f.Usage = func() { fmt.Fprintln(f.Output(), usage) }
	f.IntVar(&claim.Tests, "tests", 0, "reported total tests")
	f.IntVar(&claim.Pass, "pass", 0, "reported passes")
	f.IntVar(&claim.Fail, "fail", 0, "reported failures")
	recordedExit := f.Int("exit", 0, "recorded job exit code (omit if unknown)")
	if err := f.Parse(args); err != nil {
		if err == flag.ErrHelp {
			return 0
		}
		return 1
	}
	var exit *int
	countFlags := 0
	f.Visit(func(option *flag.Flag) {
		if option.Name == "exit" {
			exit = recordedExit
		} else {
			countFlags++
		}
	})
	if f.NArg() != 1 || countFlags != 3 {
		return problem(1, usage)
	}
	log, err := os.ReadFile(f.Arg(0))
	if err != nil {
		return problem(1, err.Error())
	}
	check := tappass.Check(string(log), exit, claim)
	return report(check, statusCode(check.Status))
}

func csv(args []string) int {
	if len(args) != 2 {
		return problem(1, usage)
	}
	sources, err := os.ReadFile(args[0])
	if err != nil {
		return problem(1, err.Error())
	}
	quotes, err := os.ReadFile(args[1])
	if err != nil {
		return problem(1, err.Error())
	}
	rows, err := quotecheck.CheckCSV(bytes.NewReader(sources), bytes.NewReader(quotes))
	if err != nil {
		return problem(4, err.Error())
	}
	if len(rows) == 0 {
		return problem(4, "quotes: no quotation rows")
	}
	code := 2
	for _, row := range rows {
		code = max(code, statusCode(row.Check.Status))
	}
	return report(rows, code)
}

func statusCode(status string) int {
	switch status {
	case "needs_evidence":
		return 2
	case "fail":
		return 3
	case "rejected":
		return 4
	}
	return 1
}

func report(value any, code int) int {
	enc := json.NewEncoder(os.Stdout)
	enc.SetIndent("", "  ")
	if err := enc.Encode(value); err != nil {
		return problem(1, err.Error())
	}
	return code
}

func problem(code int, message string) int {
	fmt.Fprintln(os.Stderr, message)
	return code
}
